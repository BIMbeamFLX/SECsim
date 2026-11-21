/**
 * Water depth of the whole world as a texture, read by the ocean shader for colour, foam,
 * transparency and the height of the swell. Pure pixel builder plus a thin three wrapper.
 */
import {
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  RGBAFormat,
  UnsignedByteType,
} from 'three';
import type { HeightGrid } from '../../heightfield';

/** Depth range of the linear shallow channels, metres. */
export const SHALLOW_RANGE_M = 4;
/** Depth range of the square-root deep channel, metres. */
export const DEEP_RANGE_M = 64;

/**
 * RGBA8 pixels, one per height node, row 0 = north. R = water depth 0..4 m (linear),
 * G = ground height above the sea 0..4 m (linear), B = sqrt(depth / 64 m),
 * A = 255 * (1 - shelter), 255 in the open sea (see sea/shelter.ts).
 * R - G is linear across the waterline, so the shader finds it where the terrain mesh has it.
 */
export function buildDepthPixels(
  grid: HeightGrid,
  shelter?: Float32Array,
): Uint8Array<ArrayBuffer> {
  const count = grid.cols * grid.rows;
  const pixels = new Uint8Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    const depth = grid.seaLevel - grid.heights[i];
    const o = i * 4;
    pixels[o] = Math.round((Math.min(Math.max(depth, 0), SHALLOW_RANGE_M) / SHALLOW_RANGE_M) * 255);
    pixels[o + 1] = Math.round(
      (Math.min(Math.max(-depth, 0), SHALLOW_RANGE_M) / SHALLOW_RANGE_M) * 255,
    );
    const deep = Math.min(Math.max(depth, 0), DEEP_RANGE_M) / DEEP_RANGE_M;
    pixels[o + 2] = Math.round(Math.sqrt(deep) * 255);
    pixels[o + 3] = Math.round((1 - Math.min(Math.max(shelter?.[i] ?? 0, 0), 1)) * 255);
  }
  return pixels;
}

/** Decode one pixel of buildDepthPixels the way the shader does; positive = water depth. */
export function decodeDepth(r: number, g: number, b: number): number {
  const shallow = ((r - g) / 255) * SHALLOW_RANGE_M;
  const deep = (b / 255) ** 2 * DEEP_RANGE_M;
  return shallow < SHALLOW_RANGE_M * 0.85 ? shallow : Math.max(shallow, deep);
}

/** Depth texture for a grid; the caller owns and disposes it. */
export function createDepthTexture(grid: HeightGrid, shelter?: Float32Array): DataTexture {
  const texture = new DataTexture(
    buildDepthPixels(grid, shelter),
    grid.cols,
    grid.rows,
    RGBAFormat,
    UnsignedByteType,
  );
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** GLSL: secSeaDepth(worldXZ) in metres, positive under water; deep outside the world. */
export const DEPTH_GLSL = /* glsl */ `
uniform sampler2D uSecDepthMap;
/** xy = world size in metres, zw = grid columns and rows. */
uniform vec4 uSecDepthGrid;
float secSeaDepth(vec2 p) {
  vec2 node = (p / uSecDepthGrid.xy + 0.5) * (uSecDepthGrid.zw - 1.0);
  vec4 s = texture2D(uSecDepthMap, (node + 0.5) / uSecDepthGrid.zw);
  float shallow = (s.r - s.g) * ${SHALLOW_RANGE_M.toFixed(1)};
  float deep = s.b * s.b * ${DEEP_RANGE_M.toFixed(1)};
  float d = shallow < ${(SHALLOW_RANGE_M * 0.85).toFixed(2)} ? shallow : max(shallow, deep);
  vec2 outside = max(abs(p) - uSecDepthGrid.xy * 0.5, 0.0);
  return mix(d, ${DEEP_RANGE_M.toFixed(1)}, smoothstep(0.0, 350.0, max(outside.x, outside.y)));
}
/** Share of calm harbour water at p, 0 in the open sea. */
float secSeaShelter(vec2 p) {
  vec2 node = (p / uSecDepthGrid.xy + 0.5) * (uSecDepthGrid.zw - 1.0);
  return 1.0 - texture2D(uSecDepthMap, (node + 0.5) / uSecDepthGrid.zw).a;
}
`;
