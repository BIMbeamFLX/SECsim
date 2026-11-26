import { DataUtils, ShaderLib, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  cropMaps,
  landWindow,
  validateCollageMeta,
  type CollageMeta,
} from '../src/world/layers/backdrop/collage';
import { createCloudBank, createPuffAtlas } from '../src/world/layers/backdrop/clouds';
import {
  buildSheetGeometry,
  createCloudSheet,
  SHEET_EXTINCTION,
  SHEET_FADE_M,
  SHEET_JITTER,
  SHEET_SLAB_M,
  SHEET_STEPS,
  sheetFade,
} from '../src/world/layers/backdrop/cloudsheet';
import type { BackdropGrid } from '../src/world/layers/backdrop/format';
import { BACKDROP_TIERS } from '../src/world/layers/backdrop/island';
import {
  createBackdropMaterial,
  createBackdropUniforms,
  createReliefTexture,
  createTownTexture,
  FULL_DETAIL,
  nodeMapBox,
} from '../src/world/layers/backdrop/material';
import {
  buildHeightHalf,
  buildShadePixels,
  createHeightTexture,
  HEIGHT_SEABED_SINK_M,
  NEUTRAL_SHADE,
} from '../src/world/layers/backdrop/shade';
import { FOG_THIN_TINT, fogTint } from '../src/world/layers/sky/fog';

function grid(cols: number, rows: number, heights: number[]): BackdropGrid {
  return { cols, rows, cellM: 25, x0: -50, z0: -50, heights: new Float32Array(heights),
    seaLevel: 0 };
}

const META = {
  version: 1,
  kind: 'collage',
  origin: { lon: -16.915, lat: 32.657 },
  grid: { cols: 4, rows: 3, cell_m: 25, x0_m: -50, z0_m: -50 },
  height: { file: 'height.u16', scale_m: 0.1, offset_m: -100 },
  landcover: { file: 'landcover.u8' },
  town: { file: 'town.u8', cols: 2, rows: 2, cell_m: 32, x0_m: 0, z0_m: 0 },
  files: { patches: 'patches.json', roads: 'roads.json' },
  sea_level_m: 0,
};

/** Fragment source of the island material after its onBeforeCompile ran. */
function islandFragment(detail = FULL_DETAIL): { fragment: string; defines: unknown } {
  const g = grid(2, 2, [1, 2, 3, 4]);
  const relief = createReliefTexture(new Uint8Array(16), g);
  const town = createTownTexture(null);
  const material = createBackdropMaterial(createBackdropUniforms(relief, g, town), detail);
  const shader = {
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
    uniforms: {},
  };
  material.onBeforeCompile(shader as never, undefined as never);
  const out = { fragment: shader.fragmentShader, defines: material.defines };
  material.dispose();
  relief.dispose();
  town.dispose();
  return out;
}

describe('collage shading maps', () => {
  it('reads the map files from meta.json and needs all three', () => {
    expect(validateCollageMeta(META).maps).toBeNull();
    const maps = {
      ao: { file: 'ao.u8', meaning: 'x' },
      curvature: { file: 'curvature.u8' },
      rock: { file: 'rock.u8' },
    };
    expect(validateCollageMeta({ ...META, maps }).maps).toEqual({
      ao: 'ao.u8',
      curvature: 'curvature.u8',
      rock: 'rock.u8',
    });
    expect(validateCollageMeta({ ...META, maps: { ao: maps.ao } }).maps).toBeNull();
  });

  it('crops the maps with the window of the height field', () => {
    const meta = validateCollageMeta(META) as CollageMeta;
    const heights = [-5, -5, -5, -5, -5, 10, 20, -5, -5, -5, -5, -5];
    const window = landWindow(heights, 4, 3, 0, 0);
    expect(window).toEqual({ col0: 1, row0: 1, cols: 2, rows: 1 });
    const file = (base: number): ArrayBuffer =>
      new Uint8Array(12).map((_, i) => base + i).buffer;
    const maps = cropMaps(meta, window, [file(0), file(100), file(200)]);
    expect(maps && [...maps.ao]).toEqual([5, 6]);
    expect(maps && [...maps.curvature]).toEqual([105, 106]);
    expect(maps && [...maps.rock]).toEqual([205, 206]);
    // A missing or mis-sized file drops all maps.
    expect(cropMaps(meta, window, [file(0), null, file(200)])).toBeNull();
    expect(cropMaps(meta, window, [file(0), new ArrayBuffer(5), file(200)])).toBeNull();
  });

  it('packs the maps per node and stands in neutral values without them', () => {
    const maps = {
      ao: new Uint8Array([10, 20]),
      curvature: new Uint8Array([30, 40]),
      rock: new Uint8Array([50, 60]),
    };
    expect([...buildShadePixels(2, maps)]).toEqual([10, 30, 50, 255, 20, 40, 60, 255]);
    const neutral = buildShadePixels(2, null);
    expect([...neutral.subarray(0, 4)]).toEqual([
      NEUTRAL_SHADE.ao,
      NEUTRAL_SHADE.curvature,
      NEUTRAL_SHADE.rock,
      0,
    ]);
    // Maps for another raster are ignored.
    expect(buildShadePixels(3, maps)[3]).toBe(0);
  });

  it('stores the heights as half floats with the sea lowered', () => {
    const g = grid(2, 2, [-30, 0, 412.5, 1861]);
    const half = buildHeightHalf(g);
    const back = [...half].map((h) => DataUtils.fromHalfFloat(h));
    expect(back[0]).toBe(-HEIGHT_SEABED_SINK_M);
    expect(back[1]).toBe(-HEIGHT_SEABED_SINK_M);
    expect(back[2]).toBeCloseTo(412.5, 0);
    expect(back[3]).toBeCloseTo(1861, -1);
    const texture = createHeightTexture(g);
    expect(texture.image.width).toBe(2);
    texture.dispose();
  });
});

describe('island material detail', () => {
  it('shades from the maps, traces ridge shadows and darkens only the light terms', () => {
    const { fragment, defines } = islandFragment();
    expect(fragment).toContain('float bdRidgeShadow(vec3 p)');
    expect(fragment).toContain('vec2 bdFlow(');
    expect(fragment).toContain('reflectedLight.directDiffuse *= bdS.sun;');
    expect(fragment).toContain('reflectedLight.indirectDiffuse *= bdS.occlusion;');
    // The hook comes after the lights are summed.
    expect(fragment.indexOf('bdS.sun;')).toBeGreaterThan(
      fragment.indexOf('#include <lights_fragment_end>'),
    );
    expect(defines).toEqual({ BD_SHADOW_STEPS: 8, BD_FINE_GULLIES: 1 });
  });

  it('spends less on the low tier', () => {
    expect(BACKDROP_TIERS.low.detail).toEqual({ shadowSteps: 0, fineGullies: false });
    expect(BACKDROP_TIERS.medium.detail.shadowSteps).toBeLessThanOrEqual(
      BACKDROP_TIERS.high.detail.shadowSteps,
    );
    expect(islandFragment(BACKDROP_TIERS.low.detail).defines).toEqual({
      BD_SHADOW_STEPS: 0,
      BD_FINE_GULLIES: 0,
    });
  });
});

describe('cloud bank from above', () => {
  it('fades the shells in only for a camera above the bank', () => {
    expect(sheetFade(600)).toBe(0);
    expect(sheetFade(SHEET_FADE_M.start)).toBe(0);
    expect(sheetFade(SHEET_FADE_M.end)).toBe(1);
    expect(sheetFade(2500)).toBe(1);
    const mid = sheetFade((SHEET_FADE_M.start + SHEET_FADE_M.end) / 2);
    expect(mid).toBeGreaterThan(0.4);
    expect(mid).toBeLessThan(0.6);
    // The deck starts above the base of the bank, so a camera inside it sees none from below.
    expect(SHEET_FADE_M.start).toBeGreaterThan(SHEET_SLAB_M.base - 300);
  });

  it('draws one plane at the top of the slab, marched down inside the cloud band', () => {
    const { positions, indices } = buildSheetGeometry([-100, -200, 300, 400]);
    // One quad: a single sheet has no seams between stacked slices.
    expect(indices.length).toBe(6);
    expect(Math.max(...indices)).toBe(3);
    for (let i = 0; i < 4; i += 1) expect(positions[i * 3 + 1]).toBe(SHEET_SLAB_M.top);
    expect(SHEET_SLAB_M.base).toBeGreaterThanOrEqual(800);
    expect(SHEET_SLAB_M.top).toBeLessThanOrEqual(1600);
    expect(SHEET_SLAB_M.top).toBeGreaterThan(SHEET_SLAB_M.base);
    // Seen straight down, a full slab hides most of the ground but not all of it.
    const through = Math.exp(-SHEET_EXTINCTION * (SHEET_SLAB_M.top - SHEET_SLAB_M.base));
    expect(through).toBeGreaterThan(0.01);
    expect(through).toBeLessThan(0.08);
    // The per-pixel share of the start jitter stays a dither, far from a screen-door stipple.
    expect(SHEET_JITTER.pixel).toBeLessThanOrEqual(0.05);
    // Cheaper tiers take fewer samples per sight line.
    expect(SHEET_STEPS.low).toBeLessThan(SHEET_STEPS.medium);
    expect(SHEET_STEPS.medium).toBeLessThanOrEqual(SHEET_STEPS.high);
  });

  it('hides the deck below the bank and shows it above', () => {
    const g = grid(2, 2, [900, 900, 900, 900]);
    const relief = createReliefTexture(new Uint8Array(16), g);
    const height = createHeightTexture(g);
    const sheet = createCloudSheet([-50, -50, -25, -25], relief, height, nodeMapBox(g));
    sheet.update(300, 1);
    expect(sheet.mesh.visible).toBe(false);
    sheet.update(2000, 0.8);
    expect(sheet.mesh.visible).toBe(true);
    expect(sheet.uniforms.uOpacity.value).toBeCloseTo(0.8, 6);
    sheet.dispose();
    relief.dispose();
    height.dispose();
  });

  it('fades the puffs against the ground only when it is given', () => {
    const puffs = new Float32Array([0, 1000, 0, 800, 300, 0, 0, 0.8]);
    const atlas = createPuffAtlas(8, 'test');
    const plain = createCloudBank(puffs, atlas);
    expect(plain.uniforms.uGroundBox.value.z).toBe(0);
    const g = grid(2, 2, [1, 2, 3, 4]);
    const height = createHeightTexture(g);
    const box = new Vector4(1, 2, 3, 4);
    const grounded = createCloudBank(puffs, atlas, { map: height, box });
    expect(grounded.uniforms.uGroundMap.value).toBe(height);
    expect(grounded.uniforms.uGroundBox.value.toArray()).toEqual([1, 2, 3, 4]);
    plain.dispose();
    grounded.dispose();
    height.dispose();
    atlas.dispose();
  });
});

describe('haze colour', () => {
  it('scatters bluer and darker over short paths and turns to the fog colour', () => {
    expect(fogTint(0)).toEqual([...FOG_THIN_TINT]);
    expect(fogTint(1)).toEqual([1, 1, 1]);
    const half = fogTint(0.5);
    expect(half[0]).toBeGreaterThan(FOG_THIN_TINT[0]);
    expect(half[0]).toBeLessThan(1);
    // Thin haze keeps more blue than red.
    expect(FOG_THIN_TINT[2]).toBeGreaterThan(FOG_THIN_TINT[0]);
  });
});
