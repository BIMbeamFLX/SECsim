import { AmbientLight, Color, Fog, Group, MathUtils, Matrix4, Vector3 } from 'three';
import { CONFIG } from '../../config';
import { createSunShadows, type SunShadows } from '../../render/shadows';
import type { Layer, WorldContext } from '../context';
import {
  celestialPole,
  DEFAULT_SKY_DATE,
  moonState,
  siderealAngle,
  type SkyDate,
} from './sky/astro';
import {
  buildSkyLut,
  type Rgb,
  sampleSky,
  skyIrradiance,
  type SkyLut,
  sunTransmittance,
} from './sky/atmosphere';
import { createSkyDome, type SkyDome } from './sky/dome';
import { createSkyEnvironment, type SkyEnvironment } from './sky/environment';
import { installAerialPerspective, uninstallAerialPerspective, visibilityM } from './sky/fog';

/** Sun irradiance above the atmosphere in scene units (a white wall in the sun is about 1). */
const SUN_IRRADIANCE = 5.2;
/** Artistic gain on the sky radiance; single scattering alone is too dark. */
const SKY_GAIN = 2.8;
/** Radiance of the sun disc relative to its irradiance; far below the real value. */
const SUN_DISC_GAIN = 30;
/** Irradiance of the full moon in scene units; far above the real 1e-6 of the sun. */
const MOON_IRRADIANCE = 0.7;
/** Radiance of the lit moon disc at night. */
const MOON_DISC_RADIANCE = 2.2;
const MOON_TINT: Rgb = [0.62, 0.76, 1.0];
/** Sky glow without sun and moon: airglow plus the lights of the town. */
const NIGHT_ZENITH: Rgb = [0.018, 0.03, 0.066];
const NIGHT_HORIZON: Rgb = [0.042, 0.054, 0.09];
/** Factor on CONFIG.render.toneMappingExposure by day: sunlit white walls end up near white. */
const DAY_EXPOSURE = 1.4;
/** Factor on the exposure in full night. */
const NIGHT_EXPOSURE = 2.6;
/** Average ground colour seen by the environment map. */
const GROUND_ALBEDO: Rgb = [0.16, 0.17, 0.13];
/** Rebuild the atmosphere table when the sun moved by this much, radians. */
const LUT_STEP_RAD = 0.004;
/** Recapture the environment map at most this often, seconds. */
const ENV_MIN_INTERVAL_S = 0.3;
/** Recapture the environment map at least this often for the drifting clouds, seconds. */
const ENV_MAX_INTERVAL_S = 30;
/** Cloud drift relative to the wind on the ground. */
const CLOUD_WIND_FACTOR = 2.2;
const CLOUD_TILE_M = 2600;
const LEGACY_SUN_DISTANCE_M = 1500;
/** The haze over a few kilometres is bluer than the horizon; half of it is sampled here. */
const HAZE_SAMPLE_ELEVATION_RAD = 0.22;
/** Share of the light arriving on the ground that comes back as diffuse fill from all sides. */
const BOUNCE_FRACTION = 0.1;

/** Distance along the view direction to terrain or sea, metres; capped. */
function viewDistanceToGround(ctx: WorldContext, forward: Vector3): number {
  const origin = ctx.camera.position;
  const sea = ctx.data.meta.sea_level_m;
  const cap = 8000;
  for (let t = 10; t < cap; t *= 1.2) {
    const x = origin.x + forward.x * t;
    const z = origin.z + forward.z * t;
    if (origin.y + forward.y * t <= Math.max(ctx.heightAt(x, z), sea)) return t;
  }
  return cap;
}

/**
 * Sky, light and atmosphere driven by ctx.env.sunDirection: scattering sky with sun, moon,
 * stars and clouds, cascaded sun or moon shadows, image based ambient light, haze and exposure.
 */
export function createSkyLayer(date: Partial<SkyDate> = {}): Layer {
  let root: Group | null = null;
  let dome: SkyDome | null = null;
  let shadows: SunShadows | null = null;
  let environment: SkyEnvironment | null = null;
  let fog: Fog | null = null;
  let bounce: AmbientLight | null = null;
  let context: WorldContext | null = null;
  let lut: SkyLut | null = null;
  let legacySunVisible = true;
  let baseExposure = 1;
  let envAge = Infinity;
  let envDirty = true;

  const skyDate: SkyDate = { ...DEFAULT_SKY_DATE, ...date };
  const sunLight = new Color();
  let sunLightIntensity = 0;
  const skyLight = new Color();
  const horizon = new Color();
  const hazeColor = new Color();
  const keyDirection = new Vector3(0, 1, 0);
  const keyColor = new Color();
  const moonColor = new Color();
  const moonDirection = new Vector3();
  const lastEnvKey = new Vector3();
  const forward = new Vector3();
  const pole = new Vector3();
  const rotation = new Matrix4();

  /** Rebuild everything that depends on the sun elevation only. */
  function rebuildAtmosphere(ctx: WorldContext, sunElevation: number): void {
    if (!dome) return;
    const params = { haze: ctx.weather.haze, viewerHeightKm: 0.05 };
    lut = buildSkyLut(sunElevation, params);
    dome.setLut(lut);
    const through = sunTransmittance(sunElevation, params);
    const strongest = Math.max(through[0], through[1], through[2]);
    sunLightIntensity = SUN_IRRADIANCE * strongest;
    if (strongest > 1e-5) {
      sunLight.setRGB(through[0] / strongest, through[1] / strongest, through[2] / strongest);
    } else sunLight.setRGB(1, 0.5, 0.25);
    const gain = SUN_IRRADIANCE * SKY_GAIN;
    const side = sampleSky(lut, 0.035, Math.PI / 2);
    const front = sampleSky(lut, 0.035, Math.PI / 5);
    horizon.setRGB(
      gain * (0.7 * side[0] + 0.3 * front[0]) + NIGHT_HORIZON[0],
      gain * (0.7 * side[1] + 0.3 * front[1]) + NIGHT_HORIZON[1],
      gain * (0.7 * side[2] + 0.3 * front[2]) + NIGHT_HORIZON[2],
    );
    const above = sampleSky(lut, HAZE_SAMPLE_ELEVATION_RAD, Math.PI / 2);
    hazeColor
      .setRGB(
        gain * above[0] + NIGHT_HORIZON[0],
        gain * above[1] + NIGHT_HORIZON[1],
        gain * above[2] + NIGHT_HORIZON[2],
      )
      .lerp(horizon, 0.5);
    const irradiance = skyIrradiance(lut);
    skyLight.setRGB(
      gain * irradiance[0] + Math.PI * NIGHT_ZENITH[0],
      gain * irradiance[1] + Math.PI * NIGHT_ZENITH[1],
      gain * irradiance[2] + Math.PI * NIGHT_ZENITH[2],
    );
    dome.uniforms.sunE.setRGB(gain, gain, gain);
    dome.uniforms.sunDisc.setRGB(
      through[0] * SUN_IRRADIANCE * SUN_DISC_GAIN,
      through[1] * SUN_IRRADIANCE * SUN_DISC_GAIN,
      through[2] * SUN_IRRADIANCE * SUN_DISC_GAIN,
    );
    envDirty = true;
  }

  function apply(dt: number, ctx: WorldContext): void {
    if (!dome || !shadows || !fog || !root) return;
    const uniforms = dome.uniforms;
    const sun = ctx.env.sunDirection;
    const sunElevation = Math.asin(MathUtils.clamp(sun.y, -1, 1));
    if (!lut || Math.abs(lut.sunElevation - sunElevation) > LUT_STEP_RAD) {
      rebuildAtmosphere(ctx, sunElevation);
    }
    const night = MathUtils.smoothstep(-sunElevation, 0.02, 0.14);
    const deepNight = MathUtils.smoothstep(-sunElevation, 0.06, 0.24);

    const moon = moonState(ctx.time.hours, skyDate);
    moonDirection.set(moon.direction.x, moon.direction.y, moon.direction.z).normalize();
    const moonUp = MathUtils.smoothstep(moonDirection.y, -0.02, 0.12);
    const moonLow = 1 - MathUtils.smoothstep(moonDirection.y, 0.0, 0.3);
    const moonStrength = MOON_IRRADIANCE * moon.illumination * moonUp;
    moonColor.setRGB(MOON_TINT[0] + 0.3 * moonLow, MOON_TINT[1], MOON_TINT[2] - 0.3 * moonLow);

    let keyIntensity = sunLightIntensity;
    if (sunLightIntensity <= 0.02) {
      keyDirection.copy(moonDirection);
      keyColor.copy(moonColor);
      keyIntensity = moonStrength * night;
    } else {
      keyDirection.copy(sun);
      keyColor.copy(sunLight);
    }

    uniforms.sunDir.copy(sun);
    uniforms.moonDir.copy(moonDirection);
    const moonDisc = MOON_DISC_RADIANCE * moonUp * (0.3 + 0.7 * night);
    uniforms.moonColor.copy(moonColor).multiplyScalar(moonDisc);
    uniforms.nightZenith.setRGB(...NIGHT_ZENITH);
    uniforms.nightHorizon.setRGB(...NIGHT_HORIZON);
    uniforms.starIntensity.value = deepNight * (1 - 0.45 * moonUp * moon.illumination);
    uniforms.time.value = ctx.time.elapsed;
    const drift = (ctx.weather.windSpeedMps * CLOUD_WIND_FACTOR * dt) / CLOUD_TILE_M;
    uniforms.cloudOffset.x -= ctx.weather.windDirection.x * drift;
    uniforms.cloudOffset.y -= ctx.weather.windDirection.z * drift;
    uniforms.cloudCover.value = ctx.weather.cloudCover;
    uniforms.keyDir.copy(keyDirection);
    uniforms.cloudLight.copy(keyColor).multiplyScalar(keyIntensity / Math.PI);
    uniforms.cloudAmbient.copy(skyLight).multiplyScalar(0.8 / Math.PI);
    const keyOnGround = keyIntensity * Math.max(keyDirection.y, 0);
    uniforms.ground.setRGB(
      (GROUND_ALBEDO[0] * (keyColor.r * keyOnGround + skyLight.r)) / Math.PI,
      (GROUND_ALBEDO[1] * (keyColor.g * keyOnGround + skyLight.g)) / Math.PI,
      (GROUND_ALBEDO[2] * (keyColor.b * keyOnGround + skyLight.b)) / Math.PI,
    );
    if (bounce) {
      bounce.color.setRGB(
        BOUNCE_FRACTION * (keyColor.r * keyOnGround + skyLight.r),
        BOUNCE_FRACTION * (keyColor.g * keyOnGround + skyLight.g),
        BOUNCE_FRACTION * (keyColor.b * keyOnGround + skyLight.b),
      );
    }
    const p = celestialPole(skyDate.latitudeDeg);
    pole.set(p.x, p.y, p.z);
    rotation.makeRotationAxis(pole, siderealAngle(ctx.time.hours, skyDate.dayOfYear));
    uniforms.starRotation.setFromMatrix4(rotation);

    root.position.copy(ctx.camera.position);
    root.updateMatrixWorld(true);

    ctx.camera.getWorldDirection(forward);
    const ground = Math.max(
      ctx.heightAt(ctx.camera.position.x, ctx.camera.position.z),
      ctx.data.meta.sea_level_m,
    );
    const height = ctx.camera.position.y - ground;
    const reach = height > 25 ? viewDistanceToGround(ctx, forward) : 0;
    shadows.update(keyDirection, keyColor, keyIntensity, height, reach);

    ctx.sun.position
      .copy(ctx.focus)
      .addScaledVector(shadows.light.position, LEGACY_SUN_DISTANCE_M);
    ctx.sun.target.position.copy(ctx.focus);
    ctx.sun.target.updateMatrixWorld();
    ctx.sun.color.copy(keyColor);
    ctx.sun.intensity = keyIntensity;
    ctx.env.sunColor.copy(keyColor);
    ctx.env.horizonColor.copy(horizon);
    fog.color.copy(hazeColor);
    fog.far = visibilityM(ctx.weather.haze);
    const exposure = MathUtils.lerp(DAY_EXPOSURE, NIGHT_EXPOSURE, night);
    ctx.renderer.toneMappingExposure = baseExposure * exposure;

    envAge += dt;
    if (keyDirection.distanceToSquared(lastEnvKey) > 0.0004) envDirty = true;
    const due = envDirty ? envAge >= ENV_MIN_INTERVAL_S : envAge >= ENV_MAX_INTERVAL_S;
    if (environment && due) {
      const texture = environment.capture();
      ctx.scene.environment = texture;
      ctx.env.envMap = texture;
      lastEnvKey.copy(keyDirection);
      envAge = 0;
      envDirty = false;
    }
  }

  return {
    name: 'sky',
    async init(ctx: WorldContext): Promise<void> {
      context = ctx;
      skyDate.latitudeDeg = date.latitudeDeg ?? ctx.data.meta.origin.lat;
      skyDate.longitudeDeg = date.longitudeDeg ?? ctx.data.meta.origin.lon;
      installAerialPerspective();
      baseExposure = CONFIG.render.toneMappingExposure;

      dome = createSkyDome(ctx.quality);
      dome.mesh.scale.setScalar(CONFIG.render.skyDomeScaleM);
      root = new Group();
      root.name = 'sky';
      root.add(dome.mesh);
      ctx.scene.add(root);

      shadows = createSunShadows(ctx.scene, ctx.renderer, ctx.camera, ctx.quality);
      legacySunVisible = ctx.sun.visible;
      ctx.sun.visible = false;

      bounce = new AmbientLight(0x000000, 1);
      bounce.name = 'sky-bounce';
      root.add(bounce);

      fog = new Fog(0xffffff, 0, visibilityM(ctx.weather.haze));
      ctx.scene.fog = fog;
      environment = createSkyEnvironment(
        ctx.renderer,
        dome.envMesh,
        ctx.quality === 'high' ? 256 : 128,
      );
      lut = null;
      envAge = Infinity;
      envDirty = true;
      apply(0, ctx);
    },
    update(dt: number, ctx: WorldContext): void {
      apply(dt, ctx);
    },
    dispose(): void {
      const ctx = context;
      environment?.dispose();
      shadows?.dispose();
      dome?.dispose();
      if (ctx) {
        if (root) ctx.scene.remove(root);
        if (ctx.scene.fog === fog) ctx.scene.fog = null;
        ctx.scene.environment = null;
        ctx.env.envMap = null;
        ctx.sun.visible = legacySunVisible;
        ctx.renderer.toneMappingExposure = baseExposure;
      }
      uninstallAerialPerspective();
      environment = null;
      shadows = null;
      dome = null;
      bounce = null;
      root = null;
      fog = null;
      lut = null;
      context = null;
    },
  };
}
