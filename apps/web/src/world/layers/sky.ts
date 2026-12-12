import {
  AmbientLight,
  Color,
  Fog,
  Group,
  HemisphereLight,
  MathUtils,
  Matrix4,
  PointLight,
  type ToneMapping,
  Vector3,
} from 'three';
import { CONFIG, type Quality } from '../../config';
import { installSceneToneMapping, uninstallSceneToneMapping } from '../../render/post';
import { createSunShadows, type SunShadows } from '../../render/shadows';
import type { Layer, WorldContext } from '../context';
import { worldZones, type ZoneCircle } from '../zones';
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
import { loadFirstSkyHdri, skyHdriUrls, type SkyHdri } from './sky/hdri';
import {
  adaptExposure,
  BLUE_HOUR_HORIZON,
  BLUE_HOUR_ZENITH,
  blueHour,
  BOUNCE_ALBEDO,
  cloudAfterglow,
  guideLight,
  hdriWeights,
  lampsOn,
  luminance,
  moonKeyIntensity,
  MOON_IRRADIANCE,
  NIGHT_HORIZON,
  NIGHT_ZENITH,
  sceneLight,
  SKY_FILL,
  SKY_FILL_WHITEN,
  SKY_GAIN,
  SUN_IRRADIANCE,
  twilightGain,
} from './sky/lighting';

/** Radiance of the sun disc relative to its irradiance; far below the real value. */
const SUN_DISC_GAIN = 30;
/** Radiance of the lit moon disc at night. */
const MOON_DISC_RADIANCE = 1.1;
const MOON_TINT: Rgb = [0.66, 0.78, 1.0];
/** Brightness of the stars; the night exposure is high, so they stay small points. */
const STAR_INTENSITY = 0.5;
/** Radiance of the warm glow the town's lamps leave low in the night sky. */
const CITY_GLOW: Rgb = [0.16, 0.073, 0.029];
/** Share of the town light that pavements throw back up: lights the figure from the sides. */
const TOWN_BOUNCE = 0.35;
/**
 * Point lights the sky layer keeps in the scene: the guide light. It stays visible at
 * intensity 0 by day, so the light count and every shader program stay the same.
 */
export const SKY_POINT_LIGHTS = 1;
/** Cool white of the guide light, like moonlight. */
const GUIDE_COLOUR = new Color(0.78, 0.85, 1.0);
/** Height of the guide light over the figure, metres; it sits on the camera side. */
const GUIDE_HEIGHT_M = 2.6;
/** How far the guide light sits towards the camera, metres. */
const GUIDE_BACK_M = 1.5;
/** Distance at which the guide light ends, metres; the pool is a few metres wide. */
const GUIDE_RANGE_M = 16;
/** Distance of the guide light to the figure the irradiance GUIDE_LIGHT refers to, m. */
const GUIDE_REFERENCE_M = 3.5;
/** Factor on CONFIG.render.toneMappingExposure at noon: sunlit white walls stay below white. */
const DAY_EXPOSURE = 2.3;
/** Photographed skies used for the fill light, relative to the app base. */
const HDRI_DIR = 'assets/hdri/';
/** Width of the sky tables, texels; tools/assets ships a .hdr copy of exactly this width. */
const HDRI_WIDTH: Record<Quality, number> = { low: 256, medium: 512, high: 1024 };
/** Rebuild the atmosphere table when the sun moved by this much, radians. */
const LUT_STEP_RAD = 0.002;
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
 * stars and clouds, cascaded sun or moon shadows, image based fill light (the model's sky
 * blended with photographed skies when present), bounce light, haze, tone curve and an
 * exposure that follows the light level.
 */
export function createSkyLayer(date: Partial<SkyDate> = {}): Layer {
  let root: Group | null = null;
  let dome: SkyDome | null = null;
  let shadows: SunShadows | null = null;
  let environment: SkyEnvironment | null = null;
  let fog: Fog | null = null;
  let bounce: AmbientLight | null = null;
  /** Town light from above, a little from below: walls get about two thirds. */
  let townGlow: HemisphereLight | null = null;
  let centre: ZoneCircle;
  /** Soft light over the player at night that keeps figure and ground readable. */
  let guide: PointLight | null = null;
  let context: WorldContext | null = null;
  let lut: SkyLut | null = null;
  let legacySunVisible = true;
  let baseExposure = 1;
  let exposure = 0;
  let toneMappingBefore: ToneMapping | null = null;
  let hdriDay: SkyHdri | null = null;
  let hdriGolden: SkyHdri | null = null;
  let generation = 0;
  let envAge = Infinity;
  let envDirty = true;

  const skyDate: SkyDate = { ...DEFAULT_SKY_DATE, ...date };
  const sunLight = new Color();
  let sunLightIntensity = 0;
  const skyLight = new Color();
  const nightZenith: Rgb = [0, 0, 0];
  const nightHorizon: Rgb = [0, 0, 0];
  const horizon = new Color();
  const hazeColor = new Color();
  const keyDirection = new Vector3(0, 1, 0);
  const keyColor = new Color();
  const moonColor = new Color();
  const lastEnvKey = new Vector3();
  const forward = new Vector3();
  const toCamera = new Vector3();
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
    const gain = SUN_IRRADIANCE * SKY_GAIN * twilightGain(sunElevation);
    const blue = blueHour(sunElevation);
    dome.uniforms.afterglow.value = cloudAfterglow(sunElevation);
    for (const c of [0, 1, 2] as const) {
      nightZenith[c] = NIGHT_ZENITH[c] + BLUE_HOUR_ZENITH[c] * blue;
      nightHorizon[c] = NIGHT_HORIZON[c] + BLUE_HOUR_HORIZON[c] * blue;
    }
    const side = sampleSky(lut, 0.035, Math.PI / 2);
    const front = sampleSky(lut, 0.035, Math.PI / 5);
    horizon.setRGB(
      gain * (0.7 * side[0] + 0.3 * front[0]) + nightHorizon[0],
      gain * (0.7 * side[1] + 0.3 * front[1]) + nightHorizon[1],
      gain * (0.7 * side[2] + 0.3 * front[2]) + nightHorizon[2],
    );
    const above = sampleSky(lut, HAZE_SAMPLE_ELEVATION_RAD, Math.PI / 2);
    hazeColor
      .setRGB(
        gain * above[0] + nightHorizon[0],
        gain * above[1] + nightHorizon[1],
        gain * above[2] + nightHorizon[2],
      )
      .lerp(horizon, 0.5);
    const irradiance = skyIrradiance(lut);
    skyLight.setRGB(
      gain * irradiance[0] + Math.PI * nightZenith[0],
      gain * irradiance[1] + Math.PI * nightZenith[1],
      gain * irradiance[2] + Math.PI * nightZenith[2],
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
    const moonDirection = ctx.env.moonDirection;
    moonDirection.set(moon.direction.x, moon.direction.y, moon.direction.z).normalize();
    const moonUp = MathUtils.smoothstep(moonDirection.y, -0.02, 0.12);
    const moonLow = 1 - MathUtils.smoothstep(moonDirection.y, 0.0, 0.3);
    ctx.env.moonVisibility = moon.illumination * moonUp;
    const moonStrength = MOON_IRRADIANCE * ctx.env.moonVisibility;
    moonColor.setRGB(MOON_TINT[0] + 0.3 * moonLow, MOON_TINT[1], MOON_TINT[2] - 0.3 * moonLow);

    let keyIntensity = sunLightIntensity;
    const keyIsMoon = sunLightIntensity <= 0.02;
    if (keyIsMoon) {
      keyDirection.copy(moonDirection);
      keyColor.copy(moonColor);
      keyIntensity = moonKeyIntensity(
        moonStrength * night,
        Math.asin(MathUtils.clamp(moonDirection.y, -1, 1)),
      );
    } else {
      keyDirection.copy(sun);
      keyColor.copy(sunLight);
    }

    uniforms.sunDir.copy(sun);
    uniforms.moonDir.copy(moonDirection);
    const moonDisc = MOON_DISC_RADIANCE * moonUp * (0.3 + 0.7 * night);
    uniforms.moonColor.copy(moonColor).multiplyScalar(moonDisc);
    uniforms.nightZenith.setRGB(...nightZenith);
    uniforms.nightHorizon.setRGB(...nightHorizon);
    uniforms.starIntensity.value =
      STAR_INTENSITY * deepNight * (1 - 0.45 * moonUp * moon.illumination);
    uniforms.time.value = ctx.time.elapsed;
    const drift = (ctx.weather.windSpeedMps * CLOUD_WIND_FACTOR * dt) / CLOUD_TILE_M;
    uniforms.cloudOffset.x -= ctx.weather.windDirection.x * drift;
    uniforms.cloudOffset.y -= ctx.weather.windDirection.z * drift;
    uniforms.cloudCover.value = ctx.weather.cloudCover;
    uniforms.keyDir.copy(keyDirection);
    uniforms.cloudLight.copy(keyColor).multiplyScalar(keyIntensity / Math.PI);
    uniforms.cloudAmbient.copy(skyLight).multiplyScalar(0.8 / Math.PI);
    const lamps = lampsOn(ctx.env.daylight);
    const keyElevation = Math.asin(MathUtils.clamp(keyDirection.y, -1, 1));
    const light = sceneLight({
      key: [keyColor.r * keyIntensity, keyColor.g * keyIntensity, keyColor.b * keyIntensity],
      keyElevation,
      keyIsMoon,
      sky: [skyLight.r, skyLight.g, skyLight.b],
    });
    const town = light.town;
    uniforms.ground.setRGB(
      (BOUNCE_ALBEDO[0] * (light.key[0] + light.sky[0] + town[0])) / Math.PI,
      (BOUNCE_ALBEDO[1] * (light.key[1] + light.sky[1] + town[1])) / Math.PI,
      (BOUNCE_ALBEDO[2] * (light.key[2] + light.sky[2] + town[2])) / Math.PI,
    );
    // Close to the cathedral the glow surrounds the viewer; offshore it sits over the town.
    const dx = centre.x - ctx.camera.position.x;
    const dz = centre.z - ctx.camera.position.z;
    const townDistance = Math.hypot(dx, dz, centre.radius * 0.45);
    uniforms.cityBearing.set(dx / townDistance, dz / townDistance);
    const glow = lamps / (1 + townDistance / 5000);
    uniforms.cityGlow.setRGB(CITY_GLOW[0] * glow, CITY_GLOW[1] * glow, CITY_GLOW[2] * glow);
    uniforms.fillGain.value = SKY_FILL;
    uniforms.fillWhiten.value = SKY_FILL_WHITEN;
    bounce?.color.setRGB(...light.bounce);
    townGlow?.color.setRGB(...town);
    townGlow?.groundColor.setRGB(
      town[0] * TOWN_BOUNCE,
      town[1] * TOWN_BOUNCE,
      town[2] * TOWN_BOUNCE,
    );
    if (guide) {
      toCamera.subVectors(ctx.camera.position, ctx.focus);
      const distance = toCamera.length();
      toCamera.y = 0;
      if (toCamera.lengthSq() > 1e-6) toCamera.setLength(GUIDE_BACK_M);
      guide.position.copy(ctx.focus).add(toCamera);
      guide.position.y += GUIDE_HEIGHT_M;
      const irradiance = guideLight(light, distance);
      guide.intensity = irradiance * GUIDE_REFERENCE_M ** guide.decay;
    }
    const weights = hdriWeights(sunElevation);
    const fillTarget = luminance(light.sky);
    const sunAzimuth = Math.atan2(sun.z, sun.x);
    uniforms.hdriDayMap.value = hdriDay?.texture ?? null;
    uniforms.hdriGoldenMap.value = hdriGolden?.texture ?? null;
    for (const [hdri, weight, out] of [
      [hdriDay, weights.day, uniforms.hdriDay],
      [hdriGolden, weights.golden, uniforms.hdriGolden],
    ] as const) {
      const measured = hdri ? luminance(hdri.irradiance) : 0;
      if (hdri && measured > 0 && weight > 0) {
        out.set((weight * fillTarget) / measured, hdri.sunAzimuth - sunAzimuth, weight);
      } else out.set(0, 0, 0);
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
    shadows.update(keyDirection, keyColor, keyIntensity, height, reach, dt);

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
    exposure = adaptExposure(exposure, DAY_EXPOSURE * light.exposure, dt);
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
      toneMappingBefore = ctx.renderer.toneMapping;
      ctx.renderer.toneMapping = installSceneToneMapping();
      exposure = 0;
      generation += 1;
      const current = generation;
      const base = `${ctx.assetBaseUrl}${HDRI_DIR}`;
      const width = HDRI_WIDTH[ctx.quality];
      void Promise.all([
        loadFirstSkyHdri(skyHdriUrls(base, 'day', width), width),
        loadFirstSkyHdri(skyHdriUrls(base, 'golden', width), width),
      ]).then(([day, golden]) => {
        if (current !== generation) {
          day?.texture.dispose();
          golden?.texture.dispose();
          return;
        }
        hdriDay = day;
        hdriGolden = golden;
        envDirty = true;
      });

      centre = worldZones(ctx.data.meta.origin).centre;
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
      townGlow = new HemisphereLight(0x000000, 0x000000, 1);
      townGlow.name = 'sky-town';
      guide = new PointLight(GUIDE_COLOUR, 0, GUIDE_RANGE_M, 1.2);
      guide.name = 'sky-guide';
      ctx.scene.add(guide);
      root.add(bounce, townGlow);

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
        if (guide) ctx.scene.remove(guide);
        if (ctx.scene.fog === fog) ctx.scene.fog = null;
        ctx.scene.environment = null;
        ctx.env.envMap = null;
        ctx.env.moonVisibility = 0;
        ctx.sun.visible = legacySunVisible;
        ctx.renderer.toneMappingExposure = baseExposure;
        if (toneMappingBefore !== null) ctx.renderer.toneMapping = toneMappingBefore;
      }
      generation += 1;
      hdriDay?.texture.dispose();
      hdriGolden?.texture.dispose();
      hdriDay = null;
      hdriGolden = null;
      toneMappingBefore = null;
      uninstallSceneToneMapping();
      uninstallAerialPerspective();
      environment = null;
      shadows = null;
      dome = null;
      bounce = null;
      townGlow = null;
      guide?.dispose();
      guide = null;
      root = null;
      fog = null;
      lut = null;
      context = null;
    },
  };
}
