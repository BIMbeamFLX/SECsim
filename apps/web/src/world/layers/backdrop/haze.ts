/**
 * Fog for scenery far beyond the fog distance. The backdrop uses the scene fog like every
 * other material, so the seam to the detailed terrain does not show. Only three's stock fog
 * needs help: it turns fully opaque at Fog.far, which would erase the island. Its stand-in
 * follows the stock curve up to HAZE.knee and saturates below 1 beyond, so distant ridges
 * turn pale instead of vanishing. A custom fog chunk (aerial perspective) is used as it is.
 */
import { ShaderChunk } from 'three';

/** Shape of the saturating fog curve. */
export const HAZE = {
  /** Fog amount up to which the curve equals the stock fog. */
  knee: 0.5,
  /** Fog amount the stock fog saturates to at Fog.far. */
  cap: 0.78,
  /** Fog amount approached far beyond Fog.far. */
  max: 0.94,
  /** Distance scale of that approach, metres. */
  farM: 35000,
} as const;

/** Saturating fog amount for a stock fog amount in 0..1 and the distance beyond Fog.far. */
export function saturateFog(fog: number, beyondM: number): number {
  let f = fog;
  if (f > HAZE.knee) {
    const room = HAZE.cap - HAZE.knee;
    f = HAZE.knee + room * (1 - Math.exp(-(f - HAZE.knee) / room));
  }
  return f + (HAZE.max - f) * (1 - Math.exp(-Math.max(beyondM, 0) / HAZE.farM));
}

/** Fog amount of three's linear fog at a view depth. */
export function stockLinearFog(depth: number, near: number, far: number): number {
  const t = Math.min(Math.max((depth - near) / (far - near), 0), 1);
  return t * t * (3 - 2 * t);
}

const STOCK_LINEAR = 'smoothstep( fogNear, fogFar, vFogDepth )';

const SATURATING_FOG_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    float bdBeyond = max(vFogDepth - 2.146 / fogDensity, 0.0);
  #else
    float fogFactor = ${STOCK_LINEAR};
    float bdBeyond = max(vFogDepth - fogFar, 0.0);
  #endif
  if (fogFactor > ${HAZE.knee.toFixed(3)}) {
    float bdRoom = ${(HAZE.cap - HAZE.knee).toFixed(3)};
    fogFactor = ${HAZE.knee.toFixed(3)} +
      bdRoom * (1.0 - exp(-(fogFactor - ${HAZE.knee.toFixed(3)}) / bdRoom));
  }
  fogFactor += (${HAZE.max.toFixed(3)} - fogFactor) *
    (1.0 - exp(-bdBeyond / ${HAZE.farM.toFixed(1)}));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif
`;

/** Whether the given fog_fragment chunk is three's own, which goes opaque at Fog.far. */
export function isStockFog(chunk: string): boolean {
  return chunk.includes(STOCK_LINEAR);
}

/**
 * Fragment code that applies the scene fog to far scenery: the installed fog chunk if it is
 * a custom one, the saturating stand-in for three's stock fog. Needs <fog_pars_fragment>.
 */
export function farFogFragment(installed: string = ShaderChunk.fog_fragment): string {
  return isStockFog(installed) ? SATURATING_FOG_FRAGMENT : '#include <fog_fragment>';
}
