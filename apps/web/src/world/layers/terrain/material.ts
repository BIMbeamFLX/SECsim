/**
 * Terrain material: MeshStandardMaterial whose colour, roughness and normal come from land
 * cover splatting in world space. Lighting, shadows and fog stay three's own.
 *
 * Every layer is a texture set of the registry, copied into two array textures: colour with a
 * height estimate in alpha, and normal xy + roughness + ambient occlusion. Sets that come from
 * files arrive late: the material starts on their stand-ins and rebuilds the arrays once.
 */
import {
  ClampToEdgeWrapping,
  DataArrayTexture,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  NoColorSpace,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
  type Texture,
} from 'three';
import type { Quality } from '../../../config';
import { addWorldVaryings, extendMaterial, insertAfter } from '../../../render/shader';
import type { TextureRegistry, TextureSet } from '../../../render/textures';
import type { HeightGrid } from '../../heightfield';
import { TERRAIN_LAYERS, layerTint } from './layers';
import type { TerrainMaps } from './maps';
import {
  measureMeanLinear,
  packNormalRoughAo,
  readTexturePixels,
  writeHeightAlpha,
} from './pixels';
import { FRAGMENT_PARS, FRAGMENT_SPLAT } from './shader.glsl';

export { TERRAIN_LAYERS } from './layers';

/** Largest edge of one generated layer, texels. */
const GENERATED_SIZE_MAX = 512;
/** Edge of the colour and of the normal array per tier when the sets come from files. */
const FILE_ARRAY_SIZE: Record<Quality, readonly [number, number]> = {
  low: [512, 0],
  medium: [1024, 512],
  high: [1024, 1024],
};
/** Edge of the arrays shown while file sets are still loading. */
const STAND_IN_SIZE = 64;
/** Camera distances between which detail normals and roughness fade out, metres. */
const DETAIL_RANGE: Record<Quality, [number, number]> = {
  low: [0, 0],
  medium: [55, 150],
  high: [90, 260],
};
const QUALITY_LEVEL: Record<Quality, number> = { low: 0, medium: 1, high: 2 };
/** Tier whose files are read: the arrays never exceed 1024, so high needs no 2048 files. */
const SOURCE_TIER: Record<Quality, Quality> = { low: 'low', medium: 'medium', high: 'medium' };
/** Sets that roads, harbour and buildings draw at the current tier; at high they load 2048. */
export const SHARED_TERRAIN_SETS: ReadonlySet<string> = new Set([
  'asphalt',
  'basalt_rock',
  'calcada',
  'cobble_basalt',
  'concrete',
  'soil',
  'stone_wall',
]);

/** Tier whose files the terrain reads for a set, so that no set is loaded at two sizes. */
export function terrainSourceTier(name: string, quality: Quality): Quality {
  return quality === 'high' && SHARED_TERRAIN_SETS.has(name) ? 'high' : SOURCE_TIER[quality];
}

/** The material with everything it owns. */
export interface TerrainMaterial {
  material: MeshStandardMaterial;
  /** Resolves when the final texture arrays are in place. */
  ready: Promise<void>;
  /** Frees the material and the textures created for it (not the registry's). */
  dispose(): void;
}

function layerArray(
  size: number,
  count: number,
  colour: boolean,
  anisotropy: number,
): DataArrayTexture {
  const texture = new DataArrayTexture(new Uint8Array(size * size * 4 * count), size, size, count);
  texture.format = RGBAFormat;
  texture.type = UnsignedByteType;
  texture.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  return texture;
}

function mapTexture(data: Uint8Array | Uint16Array, cols: number, rows: number): DataTexture {
  const type = data instanceof Uint16Array ? HalfFloatType : UnsignedByteType;
  const texture = new DataTexture(data, cols, rows, RGBAFormat, type);
  texture.colorSpace = NoColorSpace;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

type Rgb = [number, number, number];

interface LayerArrays {
  albedo: DataArrayTexture;
  nra: DataArrayTexture | null;
  means: Rgb[];
}

function layerBytes(texture: DataArrayTexture): Uint8Array {
  return (texture.image as { data: Uint8Array }).data;
}

/** Copy the colour of a set into slice `index`; returns the linear mean colour. */
function writeColour(arrays: LayerArrays, index: number, set: TextureSet): Rgb {
  const size = arrays.albedo.image.width;
  const colour = readTexturePixels(set.map, size);
  const mean = measureMeanLinear(colour);
  writeHeightAlpha(colour);
  layerBytes(arrays.albedo).set(colour, index * size * size * 4);
  return mean;
}

/** Copy normal, roughness and occlusion of a set into slice `index`, if the tier has them. */
function writeDetail(arrays: LayerArrays, index: number, set: TextureSet): void {
  if (!arrays.nra) return;
  const edge = arrays.nra.image.width;
  const packed = packNormalRoughAo(
    readTexturePixels(set.normalMap, edge),
    readTexturePixels(set.roughnessMap, edge),
  );
  layerBytes(arrays.nra).set(packed, index * edge * edge * 4);
}

function createArrays(
  count: number,
  size: number,
  nraSize: number,
  anisotropy: number,
): LayerArrays {
  return {
    albedo: layerArray(size, count, true, anisotropy),
    nra: nraSize > 0 ? layerArray(nraSize, count, false, anisotropy) : null,
    means: [],
  };
}

/** Pause until the browser had a chance to draw a frame. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** The terrain's MeshStandardMaterial with the splat shader of a quality level. */
function splatMaterial(level: number, uniforms: Record<string, IUniform>): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
  material.name = 'terrain';
  material.defines = { ...material.defines, SEC_TERRAIN_Q: level };
  extendMaterial(material, {
    key: `terrain-splat-${level}`,
    uniforms,
    edit(shader) {
      addWorldVaryings(shader);
      let fragment = insertAfter(shader.fragmentShader, 'common', FRAGMENT_PARS);
      fragment = insertAfter(fragment, 'map_fragment', FRAGMENT_SPLAT);
      fragment = insertAfter(
        fragment,
        'roughnessmap_fragment',
        'roughnessFactor = clamp(secRough, 0.05, 1.0);',
      );
      fragment = insertAfter(
        fragment,
        'normal_fragment_maps',
        'normal = normalize((viewMatrix * vec4(secNt, 0.0)).xyz);',
      );
      fragment = insertAfter(
        fragment,
        'lights_physical_fragment',
        [
          'material.specularColor *= secSpec;',
          'material.specularColorBlended *= secSpec;',
          'material.specularF90 *= secSpec;',
        ].join('\n'),
      );
      fragment = insertAfter(
        fragment,
        'aomap_fragment',
        [
          'reflectedLight.indirectDiffuse *= secAo * (1.0 - 0.35 * max(secCav, 0.0));',
          'reflectedLight.indirectSpecular *= secAo;',
        ].join('\n'),
      );
      shader.fragmentShader = fragment;
    },
  });
  return material;
}

/**
 * A material with exactly the program of the terrain at a tier, without textures or maps: for
 * linking that program ahead while another tier is shown. Dispose it after the switch.
 */
export function terrainProgramTwin(quality: Quality): MeshStandardMaterial {
  const level = QUALITY_LEVEL[quality];
  const uniforms: Record<string, IUniform> = { secAlbedoArr: { value: null } };
  if (level > 0) uniforms.secNraArr = { value: null };
  return splatMaterial(level, uniforms);
}

/**
 * Build the terrain material for a grid and its maps. bayBlendM > 0 blends the ground into the
 * backdrop colours over that distance inside the edge of the grid.
 */
export function createTerrainMaterial(
  grid: HeightGrid,
  maps: TerrainMaps,
  textures: TextureRegistry,
  quality: Quality,
  textureSize: number,
  anisotropy: number,
  bayBlendM = 0,
): TerrainMaterial {
  const level = QUALITY_LEVEL[quality];
  const count = TERRAIN_LAYERS.length;
  const sets = TERRAIN_LAYERS.map((spec) => {
    const name = textures.has(spec.name) ? spec.name : spec.fallback;
    return textures.get(name, terrainSourceTier(name, quality));
  });
  const fromFiles = sets.some((set) => !(set.map.image as { data?: unknown } | null)?.data);
  const generated = Math.min(textureSize, GENERATED_SIZE_MAX);
  const finalSize = fromFiles ? FILE_ARRAY_SIZE[quality][0] : generated;
  const finalNra = level === 0 ? 0 : fromFiles ? FILE_ARRAY_SIZE[quality][1] : generated;
  const half = new Uint16Array(maps.relief.length);
  for (let i = 0; i < half.length; i += 1) half[i] = DataUtils.toHalfFloat(maps.relief[i]);

  const owned = new Set<Texture>();
  const own = <T extends Texture>(texture: T): T => {
    owned.add(texture);
    return texture;
  };
  const means = sets.map(() => new Vector3());
  const tints = sets.map(() => new Vector3(1, 1, 1));
  const uniforms: Record<string, IUniform> = {
    secSplatA: { value: own(mapTexture(maps.splatA, maps.cols, maps.rows)) },
    secSplatB: { value: own(mapTexture(maps.splatB, maps.cols, maps.rows)) },
    secSplatC: { value: own(mapTexture(maps.splatC, maps.cols, maps.rows)) },
    secRelief: { value: own(mapTexture(half, maps.cols, maps.rows)) },
    secAlbedoArr: { value: null },
    secMapXform: {
      value: new Vector4(
        (grid.cols - 1) / grid.cols / grid.sizeX,
        (grid.rows - 1) / grid.rows / grid.sizeZ,
        0.5,
        0.5,
      ),
    },
    secMapSize: { value: new Vector2(maps.cols, maps.rows) },
    secNoUnroll: { value: 0 },
    secScale: { value: sets.map((set) => 1 / set.repeatMeters) },
    secMean: { value: means },
    secTint: { value: tints },
    secSeaLevel: { value: grid.seaLevel },
    secDetailRange: { value: new Vector2(...DETAIL_RANGE[quality]) },
    secBay: { value: new Vector3(grid.sizeX / 2, grid.sizeZ / 2, bayBlendM) },
  };
  if (level > 0) uniforms.secNraArr = { value: null };

  /** Put freshly filled arrays in front of the shader and free the ones they replace. */
  function show(arrays: LayerArrays): void {
    const previous = [uniforms.secAlbedoArr.value, uniforms.secNraArr?.value] as (Texture | null)[];
    arrays.means.forEach((mean, index) => {
      means[index].set(...mean);
      tints[index].set(...layerTint(mean, TERRAIN_LAYERS[index]));
    });
    for (const texture of [arrays.albedo, arrays.nra]) {
      if (!texture) continue;
      texture.needsUpdate = true;
      // The pixels are only needed for the one upload; keeping them would cost tens of MB.
      texture.onUpdate = () => {
        (texture.image as { data: Uint8Array | null }).data = null;
        texture.onUpdate = null;
      };
      own(texture);
    }
    uniforms.secAlbedoArr.value = arrays.albedo;
    if (uniforms.secNraArr) uniforms.secNraArr.value = arrays.nra;
    for (const texture of previous) {
      if (!texture) continue;
      texture.dispose();
      owned.delete(texture);
    }
  }

  let disposed = false;
  let ready = Promise.resolve();
  const first = fromFiles
    ? createArrays(count, STAND_IN_SIZE, level > 0 ? STAND_IN_SIZE : 0, anisotropy)
    : createArrays(count, finalSize, finalNra, anisotropy);
  first.means = sets.map((set, index) => {
    writeDetail(first, index, set);
    return writeColour(first, index, set);
  });
  show(first);
  if (fromFiles) {
    ready = Promise.all(sets.map((set) => set.ready)).then(async () => {
      if (disposed) return;
      const final = createArrays(count, finalSize, finalNra, anisotropy);
      for (let index = 0; index < count; index += 1) {
        final.means.push(writeColour(final, index, sets[index]));
        await nextTask();
        writeDetail(final, index, sets[index]);
        await nextTask();
        if (disposed) return;
      }
      show(final);
    });
  }

  const material = splatMaterial(level, uniforms);
  return {
    material,
    ready,
    dispose(): void {
      disposed = true;
      material.dispose();
      for (const texture of owned) texture.dispose();
      owned.clear();
    },
  };
}
