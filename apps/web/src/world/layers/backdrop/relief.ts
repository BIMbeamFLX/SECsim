/**
 * Relief map of the backdrop raster: per node the surface normal and a valley shade.
 * The material samples it per pixel, so shading keeps the full raster detail even where the
 * mesh is thinned out.
 */
import type { BackdropGrid } from './format';

/** Valley shade at two scales: box radius in cells and the depth that shades fully, metres. */
const SHADE_SCALES = [
  { radius: 2, depthM: 45 },
  { radius: 7, depthM: 170 },
] as const;

/** The cloud cover is evaluated on every n-th node and interpolated in between. */
const COVER_STEP = 4;
/**
 * Box blur radius of the sampled cover, in samples (COVER_STEP nodes each). The orographic
 * terms tear the cover along every ridge and gully of a slope; unblurred, that comb shows on
 * the ground mist as streaks down the fall line when the slope is seen from above.
 */
export const COVER_BLUR = 2;

/** Separable box blur of a cols x rows field, radius in cells, clamped at the edges. */
export function blurField(
  field: Float32Array,
  cols: number,
  rows: number,
  radius: number,
): Float32Array {
  if (radius <= 0) return field.slice();
  const pass = (src: Float32Array, along: number, across: number, stride: number,
    step: number): Float32Array => {
    const out = new Float32Array(src.length);
    for (let b = 0; b < across; b += 1) {
      for (let a = 0; a < along; a += 1) {
        let sum = 0;
        for (let k = -radius; k <= radius; k += 1) {
          const at = Math.min(Math.max(a + k, 0), along - 1);
          sum += src[b * stride + at * step];
        }
        out[b * stride + a * step] = sum / (2 * radius + 1);
      }
    }
    return out;
  };
  return pass(pass(field, cols, rows, cols, 1), rows, cols, 1, cols);
}

/** Summed-area table with one extra leading row and column. */
function integral(grid: BackdropGrid): Float64Array {
  const stride = grid.cols + 1;
  const table = new Float64Array(stride * (grid.rows + 1));
  for (let row = 0; row < grid.rows; row += 1) {
    let sum = 0;
    for (let col = 0; col < grid.cols; col += 1) {
      sum += grid.heights[row * grid.cols + col];
      table[(row + 1) * stride + col + 1] = table[row * stride + col + 1] + sum;
    }
  }
  return table;
}

/** Surface normal at a node from central differences (x east, y up, z south). */
export function nodeNormal(grid: BackdropGrid, col: number, row: number): [number, number, number] {
  const h = grid.heights;
  const west = Math.max(col - 1, 0);
  const east = Math.min(col + 1, grid.cols - 1);
  const north = Math.max(row - 1, 0);
  const south = Math.min(row + 1, grid.rows - 1);
  const dhdx =
    (h[row * grid.cols + east] - h[row * grid.cols + west]) / ((east - west) * grid.cellM);
  const dhdz =
    (h[south * grid.cols + col] - h[north * grid.cols + col]) / ((south - north) * grid.cellM);
  const length = Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
  return [-dhdx / length, 1 / length, -dhdz / length];
}

/** Mean height in the box of a radius around a node, clipped to the raster. */
function boxMean(
  table: Float64Array,
  grid: BackdropGrid,
  col: number,
  row: number,
  radius: number,
): number {
  const stride = grid.cols + 1;
  const r0 = Math.max(row - radius, 0);
  const r1 = Math.min(row + radius, grid.rows - 1) + 1;
  const c0 = Math.max(col - radius, 0);
  const c1 = Math.min(col + radius, grid.cols - 1) + 1;
  const sum =
    table[r1 * stride + c1] -
    table[r0 * stride + c1] -
    table[r1 * stride + c0] +
    table[r0 * stride + c0];
  return sum / ((r1 - r0) * (c1 - c0));
}

/**
 * RGBA8 pixels, one per node, row 0 = north: R and B hold normal x and z as n * 0.5 + 0.5
 * (y follows from unit length), G the cloud cover from cover(x, z) in 0..1 (sampled every
 * COVER_STEP nodes, blurred by COVER_BLUR samples), A the valley
 * shade (255 = open ground or ridge, lower = enclosed valley).
 */
export function buildReliefPixels(
  grid: BackdropGrid,
  cover: (x: number, z: number) => number = () => 0,
  blur: number = COVER_BLUR,
): Uint8Array {
  const pixels = new Uint8Array(grid.cols * grid.rows * 4);
  const table = integral(grid);
  const coverCols = Math.ceil((grid.cols - 1) / COVER_STEP) + 1;
  const coverRows = Math.ceil((grid.rows - 1) / COVER_STEP) + 1;
  const coarse = new Float32Array(coverCols * coverRows);
  for (let j = 0; j < coverRows; j += 1) {
    for (let i = 0; i < coverCols; i += 1) {
      const x = grid.x0 + i * COVER_STEP * grid.cellM;
      const z = grid.z0 + j * COVER_STEP * grid.cellM;
      coarse[j * coverCols + i] = Math.min(Math.max(cover(x, z), 0), 1);
    }
  }
  const smooth = blurField(coarse, coverCols, coverRows, blur);
  for (let row = 0; row < grid.rows; row += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      const height = grid.heights[row * grid.cols + col];
      let shade = 1;
      for (const scale of SHADE_SCALES) {
        const depth = boxMean(table, grid, col, row, scale.radius) - height;
        shade *= 1 - 0.75 * Math.min(Math.max(depth / scale.depthM, 0), 1);
      }
      const h = grid.heights;
      const west = row * grid.cols + Math.max(col - 1, 0);
      const east = row * grid.cols + Math.min(col + 1, grid.cols - 1);
      const north = Math.max(row - 1, 0) * grid.cols + col;
      const south = Math.min(row + 1, grid.rows - 1) * grid.cols + col;
      const spanX = (Math.min(col + 1, grid.cols - 1) - Math.max(col - 1, 0)) * grid.cellM;
      const spanZ = (Math.min(row + 1, grid.rows - 1) - Math.max(row - 1, 0)) * grid.cellM;
      const dhdx = (h[east] - h[west]) / spanX;
      const dhdz = (h[south] - h[north]) / spanZ;
      const length = Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
      const nx = -dhdx / length;
      const nz = -dhdz / length;
      const i = Math.min(Math.floor(col / COVER_STEP), coverCols - 2);
      const j = Math.min(Math.floor(row / COVER_STEP), coverRows - 2);
      const fx = col / COVER_STEP - i;
      const fz = row / COVER_STEP - j;
      const at = j * coverCols + i;
      const clouds =
        (smooth[at] * (1 - fx) + smooth[at + 1] * fx) * (1 - fz) +
        (smooth[at + coverCols] * (1 - fx) + smooth[at + coverCols + 1] * fx) * fz;
      const o = (row * grid.cols + col) * 4;
      pixels[o] = Math.round(nx * 127.5 + 127.5);
      pixels[o + 1] = Math.round(clouds * 255);
      pixels[o + 2] = Math.round(nz * 127.5 + 127.5);
      pixels[o + 3] = Math.round(shade * 255);
    }
  }
  return pixels;
}
