/** The GPU behind a WebGL context: its name and class. */
import { classifyGpu, type GpuClass } from './autoQuality';

/** Name and class of a GPU. */
export interface GpuInfo {
  /** Unmasked renderer string, '' if the browser hides it. */
  renderer: string;
  gpu: GpuClass;
}

type GL = WebGLRenderingContext | WebGL2RenderingContext;

/** Read the GPU behind a context. */
export function gpuInfo(gl: GL): GpuInfo {
  let renderer = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const value = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    renderer = typeof value === 'string' ? value : '';
  } catch {
    renderer = '';
  }
  return { renderer, gpu: classifyGpu(renderer) };
}

/**
 * The GPU the game will get, read from a throwaway context with the game's power preference,
 * so the tier is known before the renderer exists. 'unknown' without WebGL 2.
 */
export function detectGpu(): GpuInfo {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext('webgl2', { powerPreference: 'high-performance' });
    if (!gl) return { renderer: '', gpu: 'unknown' };
    const info = gpuInfo(gl);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return info;
  } catch {
    return { renderer: '', gpu: 'unknown' };
  }
}
