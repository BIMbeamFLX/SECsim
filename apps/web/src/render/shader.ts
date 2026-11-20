/** Small helpers for extending three's built-in materials through onBeforeCompile. */
import type { IUniform, Material, WebGLProgramParametersWithUniforms } from 'three';
import {
  WORLD_VARYINGS_FRAGMENT_PARS,
  WORLD_VARYINGS_VERTEX,
  WORLD_VARYINGS_VERTEX_PARS,
} from './noise.glsl';

/** Shader source handed to onBeforeCompile. */
export type ShaderSource = WebGLProgramParametersWithUniforms;

/** Options of extendMaterial. */
export interface ShaderExtension {
  /** Distinguishes program variants; materials with the same key share a program. */
  key: string;
  /** Uniforms merged into the shader; keep the object to update values later. */
  uniforms?: Record<string, IUniform>;
  /** Edits vertexShader and fragmentShader in place. */
  edit(shader: ShaderSource): void;
}

/** Insert code after an "#include <chunk>" line; throws if the chunk is missing. */
export function insertAfter(source: string, chunk: string, code: string): string {
  const token = `#include <${chunk}>`;
  if (!source.includes(token)) throw new Error(`Shader chunk <${chunk}> not found`);
  return source.replace(token, `${token}\n${code}`);
}

/** Insert code before an "#include <chunk>" line; throws if the chunk is missing. */
export function insertBefore(source: string, chunk: string, code: string): string {
  const token = `#include <${chunk}>`;
  if (!source.includes(token)) throw new Error(`Shader chunk <${chunk}> not found`);
  return source.replace(token, `${code}\n${token}`);
}

/** Replace an "#include <chunk>" line by code; throws if the chunk is missing. */
export function replaceChunk(source: string, chunk: string, code: string): string {
  const token = `#include <${chunk}>`;
  if (!source.includes(token)) throw new Error(`Shader chunk <${chunk}> not found`);
  return source.replace(token, code);
}

/** Add vSecWorldPos and vSecWorldNormal (world space) to both stages of a lit material. */
export function addWorldVaryings(shader: ShaderSource): void {
  shader.vertexShader = insertAfter(
    insertAfter(shader.vertexShader, 'common', WORLD_VARYINGS_VERTEX_PARS),
    'worldpos_vertex',
    WORLD_VARYINGS_VERTEX,
  );
  shader.fragmentShader = insertAfter(
    shader.fragmentShader,
    'common',
    WORLD_VARYINGS_FRAGMENT_PARS,
  );
}

/** Extend a built-in material; chains with extensions applied earlier. Returns the material. */
export function extendMaterial<T extends Material>(material: T, extension: ShaderExtension): T {
  const previousCompile = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile.call(material, shader, renderer);
    Object.assign(shader.uniforms, extension.uniforms);
    extension.edit(shader);
  };
  material.customProgramCacheKey = () => `${previousKey.call(material)}|${extension.key}`;
  material.needsUpdate = true;
  return material;
}
