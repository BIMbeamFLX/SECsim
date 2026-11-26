/**
 * The material layers of the terrain: which texture set, which colour it is steered to and how
 * it shades. Pure data and maths, no three and no DOM, so it runs in tests.
 */
import type { TextureName } from '../../../render/texgen';

/** One layer of the terrain texture arrays. */
export interface TerrainLayerSpec {
  /** Constant name in the shader (SEC_L_<id>). */
  id: string;
  /** Texture set of the registry. */
  name: string;
  /** Generated set used when `name` is not available (no downloaded assets). */
  fallback: TextureName;
  /** Mean colour the layer is steered to, sRGB bytes: the Madeira palette. */
  target: readonly [number, number, number];
  /** How far the mean of the texture is pulled to the target, 0..1. */
  steer: number;
  /** Share of the texture contrast kept; the rest is the mean colour. */
  contrast: number;
  /** Specular strength: self-shadowing ground cover has next to no sheen. */
  specular: number;
  /** Lower bound of the roughness. */
  roughMin: number;
  /** Strength of the detail normal map. */
  normal: number;
}

/** Layers in array order. Rock layers are sampled triplanar. */
export const TERRAIN_LAYERS: readonly TerrainLayerSpec[] = [
  layer('LAWN', 'grass_lawn', 'grass', [76, 100, 48], 0.8, 0.9, 0.12, 0.9, 1.2),
  layer('GRASS', 'grass', 'grass', [84, 102, 50], 0.75, 1.0, 0.12, 0.9, 1.3),
  layer('SPARSE', 'grass_sparse', 'grass', [98, 100, 54], 0.75, 1.0, 0.14, 0.9, 1.3),
  layer('DRY', 'grass_dry', 'grass', [140, 130, 88], 0.7, 1.0, 0.18, 0.88, 1.0),
  layer('MOSS', 'moss', 'forest_floor', [76, 96, 48], 0.7, 1.0, 0.14, 0.9, 1.3),
  layer('FOREST', 'forest_floor', 'forest_floor', [88, 76, 50], 0.7, 1.0, 0.18, 0.88, 1.3),
  layer('SOIL', 'soil', 'soil', [104, 72, 50], 0.8, 1.0, 0.3, 0.82, 1.2),
  layer('SOILL', 'soil_leaves', 'soil', [94, 86, 52], 0.7, 1.0, 0.22, 0.85, 1.2),
  layer('BASALT', 'basalt_rock', 'basalt_rock', [58, 56, 56], 0.9, 1.0, 0.7, 0.6, 1.0),
  layer('COAST', 'coast_rock', 'basalt_rock', [47, 46, 47], 0.9, 1.0, 0.8, 0.55, 1.0),
  layer('SAND', 'sand_dark', 'sand_dark', [74, 70, 66], 0.9, 1.0, 0.4, 0.8, 0.8),
  layer('PEBBLE', 'pebbles', 'pebbles', [90, 88, 86], 0.9, 1.0, 0.6, 0.65, 1.0),
  layer('PAVED', 'concrete', 'concrete', [126, 124, 118], 0.85, 1.0, 0.45, 0.78, 0.9),
  // Basalt setts: steered all the way to a neutral grey, as the lanes of the roads layer are
  // (roads/materials.ts); at 0.8 the brown of the scan showed through in the sun.
  layer('SETTS', 'cobble_basalt', 'cobble_basalt', [100, 100, 102], 1.0, 1.0, 0.45, 0.75, 1.0),
  layer('CALCADA', 'calcada', 'calcada', [132, 127, 118], 0.8, 1.0, 0.5, 0.75, 1.0),
];

function layer(
  id: string,
  name: string,
  fallback: TextureName,
  target: readonly [number, number, number],
  steer: number,
  contrast: number,
  specular: number,
  roughMin: number,
  normal: number,
): TerrainLayerSpec {
  return { id, name, fallback, target, steer, contrast, specular, roughMin, normal };
}

/** sRGB byte to linear light. */
export function srgbByteToLinear(byte: number): number {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Linear multiplier that pulls a texture with the given linear mean to the layer target. */
export function layerTint(
  mean: readonly [number, number, number],
  spec: TerrainLayerSpec,
): [number, number, number] {
  const tint: [number, number, number] = [1, 1, 1];
  for (let k = 0; k < 3; k += 1) {
    const ratio = srgbByteToLinear(spec.target[k]) / Math.max(mean[k], 1e-3);
    tint[k] = Math.min(Math.max(1 + (ratio - 1) * spec.steer, 0.15), 4);
  }
  return tint;
}

function glslFloat(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : `${value}`;
}

/** GLSL: layer count, an index constant per layer and the per-layer shading constants. */
export function terrainLayerGlsl(): string {
  const count = TERRAIN_LAYERS.length;
  const list = (pick: (spec: TerrainLayerSpec) => number): string =>
    TERRAIN_LAYERS.map((spec) => glslFloat(pick(spec))).join(', ');
  return [
    `#define SEC_N ${count}`,
    ...TERRAIN_LAYERS.map((spec, index) => `#define SEC_L_${spec.id} ${index}`),
    `const float SEC_CONTRAST[SEC_N] = float[SEC_N](${list((spec) => spec.contrast)});`,
    `const float SEC_SPEC[SEC_N] = float[SEC_N](${list((spec) => spec.specular)});`,
    `const float SEC_ROUGH_MIN[SEC_N] = float[SEC_N](${list((spec) => spec.roughMin)});`,
    `const float SEC_NRM[SEC_N] = float[SEC_N](${list((spec) => spec.normal)});`,
  ].join('\n');
}
