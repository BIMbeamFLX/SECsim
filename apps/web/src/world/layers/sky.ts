import { Color, Fog, HemisphereLight, MathUtils, Vector3 } from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { CONFIG } from '../../config';
import type { Layer, WorldContext } from '../context';
import { sunDirection } from '../sun';

const SUN_DISTANCE_M = 1500;
const SUN_INTENSITY = 3.4;
const SKY_LIGHT_INTENSITY = 2;

const FOG_DAY = new Color(0xb9cfe3);
const FOG_DUSK = new Color(0xd9a37a);
const FOG_NIGHT = new Color(0x0a1220);
const SUN_NOON = new Color(0xfff4e0);
const SUN_LOW = new Color(0xffb070);

/** Sky dome, sun, sky light and distance fog, all driven by ctx.time.hours. */
export function createSkyLayer(): Layer {
  let sky: Sky | null = null;
  let skyLight: HemisphereLight | null = null;
  let fog: Fog | null = null;
  let scene: WorldContext['scene'] | null = null;
  const direction = new Vector3();
  const fogColour = new Color();

  function apply(ctx: WorldContext): void {
    if (!sky || !skyLight || !fog) return;
    const dir = sunDirection(
      ctx.time.hours,
      ctx.data.meta.origin.lat,
      CONFIG.time.declinationDeg,
    );
    direction.set(dir.x, dir.y, dir.z).normalize();
    const day = MathUtils.smoothstep(direction.y, -0.08, 0.18);
    const high = MathUtils.smoothstep(direction.y, 0.05, 0.45);

    sky.material.uniforms.sunPosition.value.copy(direction);
    sky.position.copy(ctx.camera.position);

    const lightDir = direction.y > 0.02 ? direction : direction.clone().setY(0.02).normalize();
    ctx.sun.position.copy(ctx.focus).addScaledVector(lightDir, SUN_DISTANCE_M);
    ctx.sun.target.position.copy(ctx.focus);
    ctx.sun.target.updateMatrixWorld();
    ctx.sun.intensity = SUN_INTENSITY * day;
    ctx.sun.color.copy(SUN_LOW).lerp(SUN_NOON, high);
    ctx.sun.castShadow = day > 0.05;

    skyLight.intensity = SKY_LIGHT_INTENSITY * (0.16 + 0.84 * day);
    fogColour.copy(FOG_NIGHT).lerp(FOG_DUSK, day).lerp(FOG_DAY, high);
    fog.color.copy(fogColour);
  }

  return {
    name: 'sky',
    async init(ctx: WorldContext): Promise<void> {
      scene = ctx.scene;
      sky = new Sky();
      sky.name = 'sky';
      sky.scale.setScalar(CONFIG.render.skyDomeScaleM);
      const uniforms = sky.material.uniforms;
      uniforms.turbidity.value = 4;
      uniforms.rayleigh.value = 1.6;
      uniforms.mieCoefficient.value = 0.004;
      uniforms.mieDirectionalG.value = 0.8;
      scene.add(sky);

      skyLight = new HemisphereLight(0xbfd9ff, 0x6b6250, SKY_LIGHT_INTENSITY);
      skyLight.name = 'sky-light';
      scene.add(skyLight);

      fog = new Fog(FOG_DAY, ctx.settings.viewDistanceM * 0.12, ctx.settings.viewDistanceM);
      scene.fog = fog;

      const shadow = ctx.sun.shadow;
      const range = ctx.settings.shadowRangeM;
      shadow.mapSize.set(ctx.settings.shadowMapSize, ctx.settings.shadowMapSize);
      shadow.camera.left = -range;
      shadow.camera.right = range;
      shadow.camera.top = range;
      shadow.camera.bottom = -range;
      shadow.camera.near = 100;
      shadow.camera.far = SUN_DISTANCE_M * 2;
      shadow.camera.updateProjectionMatrix();
      shadow.bias = -0.00003;
      shadow.normalBias = 0.05;
      shadow.map?.dispose();
      shadow.map = null;
      apply(ctx);
    },
    update(_dt: number, ctx: WorldContext): void {
      apply(ctx);
    },
    dispose(): void {
      if (sky) {
        scene?.remove(sky);
        sky.geometry.dispose();
        sky.material.dispose();
      }
      if (skyLight) scene?.remove(skyLight);
      if (scene && scene.fog === fog) scene.fog = null;
      sky = null;
      skyLight = null;
      fog = null;
    },
  };
}
