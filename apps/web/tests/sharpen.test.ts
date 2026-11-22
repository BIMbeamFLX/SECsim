import {
  BoxGeometry,
  DataArrayTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  Scene,
  ShaderMaterial,
  Texture,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { anisotropyFor, isAnisotropic, raiseAnisotropy } from '../src/render/anisotropy';
import { POST_TIERS, sharpenPeak } from '../src/render/post';

describe('contrast adaptive sharpening', () => {
  it('maps strength to the CAS lobe between -1/8 and -1/5, 0 switches it off', () => {
    expect(sharpenPeak(0)).toBe(0);
    expect(sharpenPeak(-1)).toBe(0);
    expect(sharpenPeak(1)).toBeCloseTo(-0.2);
    expect(sharpenPeak(2)).toBeCloseTo(-0.2);
    expect(sharpenPeak(0.5)).toBeCloseTo(-1 / 6.5);
  });

  it('sharpens every tier lightly, more on the higher ones', () => {
    const { low, medium, high } = POST_TIERS;
    for (const tier of [low, medium, high]) {
      expect(tier.sharpen).toBeGreaterThan(0);
      expect(tier.sharpen).toBeLessThanOrEqual(0.75);
    }
    expect(low.sharpen).toBeLessThanOrEqual(medium.sharpen);
    expect(medium.sharpen).toBeLessThanOrEqual(high.sharpen);
    expect(high.msaaSamples).toBeGreaterThanOrEqual(medium.msaaSamples);
    expect(medium.msaaSamples).toBeGreaterThanOrEqual(low.msaaSamples);
  });
});

/** A renderer stub with what raiseAnisotropy touches. */
function fakeRenderer(uploaded: Set<Texture>) {
  const properties = new WeakMap<object, Record<string, unknown>>();
  const gl = { TEXTURE_2D: 1, TEXTURE_2D_ARRAY: 2, TEXTURE_3D: 3, TEXTURE_CUBE_MAP: 4 } as Record<
    string,
    unknown
  >;
  gl.texParameterf = vi.fn();
  const bindTexture = vi.fn();
  const renderer = {
    extensions: { get: () => ({ TEXTURE_MAX_ANISOTROPY_EXT: 0x84fe }) },
    getContext: () => gl,
    state: { bindTexture },
    properties: {
      get(object: object): Record<string, unknown> {
        let entry = properties.get(object);
        if (!entry) {
          entry = uploaded.has(object as Texture) ? { __webglTexture: {} } : {};
          properties.set(object, entry);
        }
        return entry;
      },
    },
  };
  return { renderer: renderer as unknown as WebGLRenderer, gl, bindTexture };
}

describe('anisotropic filtering sweep', () => {
  it('caps the tier value by the GPU and never goes below 1', () => {
    expect(anisotropyFor(16, 8)).toBe(8);
    expect(anisotropyFor(4, 16)).toBe(4);
    expect(anisotropyFor(0, 16)).toBe(1);
  });

  it('only counts trilinear mipmapped textures', () => {
    expect(isAnisotropic(new Texture())).toBe(true);
    const flat = new Texture();
    flat.minFilter = LinearFilter;
    expect(isAnisotropic(flat)).toBe(false);
    const pixel = new Texture();
    pixel.magFilter = NearestFilter;
    expect(isAnisotropic(pixel)).toBe(false);
  });

  it('raises missed textures, keeps higher ones and updates uploaded ones in place', () => {
    const low = new Texture();
    low.anisotropy = 2;
    const high = new Texture();
    high.anisotropy = 16;
    const label = new Texture();
    label.minFilter = LinearFilter;
    const layers = new DataArrayTexture(new Uint8Array(4), 1, 1, 1);
    layers.magFilter = LinearFilter;
    layers.minFilter = LinearMipmapLinearFilter;
    const scene = new Scene();
    scene.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map: low, normalMap: high })));
    scene.add(
      new Mesh(
        new BoxGeometry(),
        new ShaderMaterial({ uniforms: { a: { value: label }, b: { value: [layers] } } }),
      ),
    );
    const { renderer, gl, bindTexture } = fakeRenderer(new Set([low]));

    expect(raiseAnisotropy(renderer, scene, 8)).toBe(2);
    expect(low.anisotropy).toBe(8);
    expect(high.anisotropy).toBe(16);
    expect(label.anisotropy).toBe(1);
    expect(layers.anisotropy).toBe(8);
    // Only the uploaded texture is set on the GPU; the others take it on upload.
    expect(bindTexture).toHaveBeenCalledTimes(1);
    expect(bindTexture.mock.calls[0][0]).toBe(gl.TEXTURE_2D);
    expect(gl.texParameterf).toHaveBeenCalledWith(gl.TEXTURE_2D, 0x84fe, 8);
    expect(raiseAnisotropy(renderer, scene, 8)).toBe(0);
    expect(raiseAnisotropy(renderer, scene, 1)).toBe(0);
  });
});
