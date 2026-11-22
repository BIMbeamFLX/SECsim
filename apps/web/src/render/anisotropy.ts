/**
 * Anisotropic filtering for every mipmapped texture the scene draws: ground, facades, roofs,
 * models and the backdrop maps. Layers set it where they create textures; this sweep raises the
 * ones that were missed (model textures, data maps, fixed values) to the tier's level. Textures
 * already on the GPU get the new value directly, without a second upload.
 */
import {
  LinearMipmapLinearFilter,
  type Material,
  type Mesh,
  NearestFilter,
  NearestMipmapLinearFilter,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from 'three';

/** Anisotropy for a tier value and a GPU maximum: at least 1, never above either. */
export function anisotropyFor(tier: number, gpuMax: number): number {
  return Math.max(1, Math.floor(Math.min(tier, gpuMax)));
}

/** True if anisotropic filtering changes how the texture is sampled (trilinear mipmaps). */
export function isAnisotropic(texture: Texture): boolean {
  if (texture.magFilter === NearestFilter) return false;
  return (
    texture.minFilter === LinearMipmapLinearFilter ||
    texture.minFilter === NearestMipmapLinearFilter
  );
}

function isTexture(value: unknown): value is Texture {
  return (value as Texture | null)?.isTexture === true;
}

/** Textures a material samples: its own slots, ShaderMaterial uniforms, compiled uniforms. */
function materialTextures(
  material: Material,
  compiled: Record<string, { value: unknown }> | undefined,
  found: Set<Texture>,
): void {
  for (const value of Object.values(material)) if (isTexture(value)) found.add(value);
  const uniforms = [
    (material as Material & { uniforms?: Record<string, { value: unknown }> }).uniforms,
    compiled,
  ];
  for (const group of uniforms) {
    if (!group) continue;
    for (const uniform of Object.values(group)) {
      const value = uniform?.value;
      if (isTexture(value)) found.add(value);
      else if (Array.isArray(value)) for (const item of value) if (isTexture(item)) found.add(item);
    }
  }
}

interface TextureState {
  __webglTexture?: WebGLTexture;
  __currentAnisotropy?: number;
}

function textureTarget(gl: WebGL2RenderingContext, texture: Texture): number {
  const kind = texture as Texture & {
    isDataArrayTexture?: boolean;
    isCompressedArrayTexture?: boolean;
    isData3DTexture?: boolean;
    isCubeTexture?: boolean;
  };
  if (kind.isDataArrayTexture || kind.isCompressedArrayTexture) return gl.TEXTURE_2D_ARRAY;
  if (kind.isData3DTexture) return gl.TEXTURE_3D;
  if (kind.isCubeTexture) return gl.TEXTURE_CUBE_MAP;
  return gl.TEXTURE_2D;
}

/**
 * Raise the anisotropy of every mipmapped texture under root to `value` (already capped by the
 * GPU). Never lowers a value a layer chose. Returns how many textures changed.
 */
export function raiseAnisotropy(renderer: WebGLRenderer, root: Object3D, value: number): number {
  if (value <= 1) return 0;
  const extension = renderer.extensions.get('EXT_texture_filter_anisotropic') as {
    TEXTURE_MAX_ANISOTROPY_EXT: number;
  } | null;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const textures = new Set<Texture>();
  root.traverse((object) => {
    const material = (object as Mesh).material as Material | Material[] | undefined;
    if (!material) return;
    for (const item of Array.isArray(material) ? material : [material]) {
      const compiled = (renderer.properties.get(item) as { uniforms?: Record<string, never> })
        .uniforms;
      materialTextures(item, compiled, textures);
    }
  });
  let changed = 0;
  for (const texture of textures) {
    if (texture.anisotropy >= value || !isAnisotropic(texture)) continue;
    texture.anisotropy = value;
    changed += 1;
    const state = renderer.properties.get(texture) as TextureState;
    // Not uploaded yet: the upload applies the new value.
    if (!state.__webglTexture || !extension) continue;
    const target = textureTarget(gl, texture);
    renderer.state.bindTexture(target, state.__webglTexture);
    gl.texParameterf(target, extension.TEXTURE_MAX_ANISOTROPY_EXT, value);
    state.__currentAnisotropy = value;
  }
  return changed;
}
