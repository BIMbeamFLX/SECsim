/** The GPU behind a WebGL context: its name, and the time it spends on a frame. */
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

/** GPU time of whole frames from EXT_disjoint_timer_query_webgl2. */
export interface GpuTimer {
  /** Start timing; call before the frame's first draw. */
  begin(): void;
  /** Stop timing; call after the frame's last draw. */
  end(): void;
  /** GPU time of the newest finished measurement since the last call, ms; null if none. */
  take(): number | null;
  dispose(): void;
}

const TIME_ELAPSED = 0x88bf;
const GPU_DISJOINT = 0x8fbb;
/** Frames between two measurements: a query per frame is not free on ANGLE. */
const EVERY = 4;

/** A frame timer for a WebGL 2 context; null where the extension is missing. */
export function createGpuTimer(gl: GL): GpuTimer | null {
  if (!('createQuery' in gl) || !gl.getExtension('EXT_disjoint_timer_query_webgl2')) return null;
  const gl2 = gl;
  let active: WebGLQuery | null = null;
  let pending: WebGLQuery | null = null;
  let latest: number | null = null;
  let frame = 0;
  return {
    begin(): void {
      if (pending) {
        if (gl2.getQueryParameter(pending, gl2.QUERY_RESULT_AVAILABLE)) {
          const disjoint = gl2.getParameter(GPU_DISJOINT) === true;
          const ns = gl2.getQueryParameter(pending, gl2.QUERY_RESULT) as number;
          if (!disjoint && ns > 0) latest = ns / 1e6;
          gl2.deleteQuery(pending);
          pending = null;
        }
      }
      frame += 1;
      if (pending || frame % EVERY !== 0) return;
      active = gl2.createQuery();
      if (active) gl2.beginQuery(TIME_ELAPSED, active);
    },
    end(): void {
      if (!active) return;
      gl2.endQuery(TIME_ELAPSED);
      pending = active;
      active = null;
    },
    take(): number | null {
      const value = latest;
      latest = null;
      return value;
    },
    dispose(): void {
      if (active) gl2.endQuery(TIME_ELAPSED);
      for (const query of [active, pending]) if (query) gl2.deleteQuery(query);
      active = pending = null;
    },
  };
}
