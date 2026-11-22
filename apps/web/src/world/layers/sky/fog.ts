/**
 * Aerial perspective for every built-in material: replaces three's linear fog (scene.fog as
 * Fog) by height and distance dependent haze. Patches the global fog shader chunks, so it
 * must be installed before the first frame compiles materials. FogExp2 keeps its meaning.
 */
import { ShaderChunk } from 'three';

/** Optical depth the haze reaches at sea level over the distance Fog.far. */
export const FOG_OPTICAL_DEPTH_AT_FAR = 3;
/** Height over which the haze density drops to 1/e, metres. */
export const FOG_SCALE_HEIGHT_M = 1400;
/** Relative extinction per colour channel; blue fades in first, like distant mountains. */
export const FOG_CHANNEL_WEIGHTS = [0.78, 1.0, 1.32] as const;
/**
 * Colour of thin haze relative to the fog colour (the horizon): over a few kilometres the air
 * scatters bluer and darker light than the long path to the horizon, so distant slopes turn
 * blue instead of milky. Thick haze converges on the fog colour, so the horizon stays seamless.
 */
export const FOG_THIN_TINT = [0.72, 0.84, 1.0] as const;
const TINT_GLSL = FOG_THIN_TINT.map((t) => t.toFixed(3)).join(', ');

const MARKER = '// sec-aerial-perspective';
const WEIGHTS_GLSL = FOG_CHANNEL_WEIGHTS.map((weight) => weight.toFixed(2)).join(', ');

const PARS_VERTEX = /* glsl */ `${MARKER}
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vSecFogRay;
#endif
`;

const VERTEX = /* glsl */ `${MARKER}
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vSecFogRay = mvPosition.xyz * mat3( viewMatrix );
#endif
`;

const PARS_FRAGMENT = /* glsl */ `${MARKER}
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vSecFogRay;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif
`;

const FRAGMENT = /* glsl */ `${MARKER}
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
	#else
		float secFogDist = length( vSecFogRay );
		float secFogK = vSecFogRay.y / ${FOG_SCALE_HEIGHT_M.toFixed(1)};
		float secFogPath = abs( secFogK ) > 0.0001 ? ( 1.0 - exp( - secFogK ) ) / secFogK : 1.0;
		float secFogDepth = ( ${FOG_OPTICAL_DEPTH_AT_FAR.toFixed(1)} / fogFar )
			* exp( - max( cameraPosition.y, - 100.0 ) / ${FOG_SCALE_HEIGHT_M.toFixed(1)} )
			* secFogPath * max( secFogDist - fogNear, 0.0 );
		vec3 secFog = 1.0 - exp( - secFogDepth * vec3( ${WEIGHTS_GLSL} ) );
		float secFogMean = ( secFog.r + secFog.g + secFog.b ) / 3.0;
		vec3 secFogColor = fogColor
			* mix( vec3( ${TINT_GLSL} ), vec3( 1.0 ), secFogMean * secFogMean );
		#if defined( SEC_LIGHTS_DECLARED ) && ( NUM_SUN_LIGHTS > 0 )
			vec3 secFogSun = sunLights[ 0 ].direction * mat3( viewMatrix );
			float secFogCos = max( dot( vSecFogRay / max( secFogDist, 0.001 ), secFogSun ), 0.0 );
			secFogColor += sunLights[ 0 ].color
				* ( 0.02 * pow( secFogCos, 5.0 ) + 0.06 * pow( secFogCos, 40.0 ) );
		#endif
		#if defined( TONE_MAPPING )
			secFogColor = toneMapping( secFogColor );
		#endif
		secFogColor = linearToOutputTexel( vec4( secFogColor, 1.0 ) ).rgb;
		gl_FragColor.rgb = mix( gl_FragColor.rgb, secFogColor, secFog );
	#endif
#endif
`;

const LIGHTS_DEFINE = `${MARKER}\n#define SEC_LIGHTS_DECLARED\n`;

type ChunkName = 'fog_pars_vertex' | 'fog_vertex' | 'fog_pars_fragment' | 'fog_fragment';

const PATCHES: Record<ChunkName, string> = {
  fog_pars_vertex: PARS_VERTEX,
  fog_vertex: VERTEX,
  fog_pars_fragment: PARS_FRAGMENT,
  fog_fragment: FRAGMENT,
};

const originals = new Map<string, string>();

/** Fraction of light replaced by haze over a path, per channel; mirrors the shader. */
export function fogAmount(
  distanceM: number,
  cameraHeightM: number,
  riseM: number,
  fogFarM: number,
): [number, number, number] {
  const k = riseM / FOG_SCALE_HEIGHT_M;
  const path = Math.abs(k) > 1e-4 ? (1 - Math.exp(-k)) / k : 1;
  const depth =
    (FOG_OPTICAL_DEPTH_AT_FAR / fogFarM) *
    Math.exp(-Math.max(cameraHeightM, -100) / FOG_SCALE_HEIGHT_M) *
    path *
    Math.max(distanceM, 0);
  const [r, g, b] = FOG_CHANNEL_WEIGHTS;
  return [1 - Math.exp(-depth * r), 1 - Math.exp(-depth * g), 1 - Math.exp(-depth * b)];
}

/** Colour factor of the haze for a mean fog amount 0..1; mirrors the shader. */
export function fogTint(mean: number): [number, number, number] {
  const t = Math.min(Math.max(mean, 0), 1) ** 2;
  const [r, g, b] = FOG_THIN_TINT;
  return [r + (1 - r) * t, g + (1 - g) * t, b + (1 - b) * t];
}

/** Distance at which the haze reaches optical depth 3 at sea level, for a haze amount 0..1. */
export function visibilityM(haze: number): number {
  const clear = 1 - Math.min(Math.max(haze, 0), 1);
  return 5000 + 70000 * clear * clear;
}

/** True while the patched fog chunks are installed. */
export function isAerialPerspectiveInstalled(): boolean {
  return ShaderChunk.fog_fragment.startsWith(MARKER);
}

/** Install the haze chunks; idempotent. Materials compiled earlier keep the old fog. */
export function installAerialPerspective(): void {
  if (isAerialPerspectiveInstalled()) return;
  for (const name of Object.keys(PATCHES) as ChunkName[]) {
    originals.set(name, ShaderChunk[name]);
    ShaderChunk[name] = PATCHES[name];
  }
  originals.set('lights_pars_begin', ShaderChunk.lights_pars_begin);
  ShaderChunk.lights_pars_begin = LIGHTS_DEFINE + ShaderChunk.lights_pars_begin;
}

/** Restore three's own fog chunks; materials compiled meanwhile keep the haze. */
export function uninstallAerialPerspective(): void {
  if (!isAerialPerspectiveInstalled()) return;
  const chunks = ShaderChunk as Record<string, string>;
  for (const [name, source] of originals) chunks[name] = source;
  originals.clear();
}
