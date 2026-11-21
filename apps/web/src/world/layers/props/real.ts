/**
 * Which prop slots are drawn from real models, at what distances, and the glue between the
 * loaded prop sets and the scatter renderer.
 */
import { Color, type IUniform, type MeshStandardMaterial } from 'three';
import type { Quality } from '../../../config';
import { extendMaterial, insertAfter } from '../../../render/shader';
import type { ScatterItems } from '../vegetation/scatter';
import type { PropAsset, PropName } from './library';
import { LAMP_HEAD, Prop } from './models';
import type { LampHeads } from './placement';

/** How a real model takes over a prop slot. */
export interface RealProp {
  prop: PropName;
  /** Slot of Prop the model replaces. */
  slot: number;
  /** The detailed level is drawn up to nearM, the simplified one up to farM (medium tier). */
  nearM: number;
  farM: number;
  /** What the procedural renderer draws beyond farM. */
  beyond: 'lamp' | 'simple' | 'nothing';
}

/** Real models of the props layer. */
export const REAL_PROPS: readonly RealProp[] = [
  { prop: 'street_lamp_b', slot: Prop.LampModern, nearM: 30, farM: 85, beyond: 'lamp' },
  { prop: 'street_lamp', slot: Prop.LampHistoric, nearM: 30, farM: 85, beyond: 'lamp' },
  { prop: 'chair', slot: Prop.Chair, nearM: 9, farM: 45, beyond: 'simple' },
  { prop: 'ping_pong_table', slot: Prop.TableTennis, nearM: 30, farM: 420, beyond: 'nothing' },
];

/** Factor on the distances of REAL_PROPS per quality tier. */
export const REAL_DISTANCE_SCALE: Record<Quality, number> = { low: 0.7, medium: 1, high: 1.6 };

/** Light colour of lamp glass at night, linear. */
const GLOW_COLOUR = new Color(0xffd9a0);

/** Items of one model slot as a list of its own, with model index 0. */
export function selectItems(items: ScatterItems, slot: number): ScatterItems {
  const picked: number[] = [];
  for (let i = 0; i < items.count; i += 1) if (items.model[i] === slot) picked.push(i);
  const count = picked.length;
  const out: ScatterItems = {
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    z: new Float32Array(count),
    model: new Uint16Array(count),
    scale: new Float32Array(count),
    scaleY: new Float32Array(count),
    rot: new Float32Array(count),
    tint: new Float32Array(count * 3),
  };
  picked.forEach((i, n) => {
    out.x[n] = items.x[i];
    out.y[n] = items.y[i];
    out.z[n] = items.z[i];
    out.scale[n] = items.scale[i];
    out.scaleY[n] = items.scaleY[i];
    out.rot[n] = items.rot[i];
    out.tint.set(items.tint.subarray(i * 3, i * 3 + 3), n * 3);
  });
  return out;
}

/** Lamp heads of the models in use: from the manifests of real lamps, else procedural. */
export function lampHeadsOf(assets: ReadonlyMap<PropName, PropAsset>): LampHeads {
  const head = (name: PropName, fallback: { up: number; out: number }) => {
    const light = assets.get(name)?.manifest.light;
    return light ? { up: light[1], out: light[2] } : fallback;
  };
  return {
    modern: head('street_lamp_b', LAMP_HEAD.modern),
    historic: head('street_lamp', LAMP_HEAD.historic),
  };
}

/** Make the faces marked by aGlow emit light, scaled by the shared night uniform. */
export function addLampGlow(
  material: MeshStandardMaterial,
  glow: IUniform<number>,
): MeshStandardMaterial {
  return extendMaterial(material, {
    key: 'sec-real-lamp',
    uniforms: { uSecGlow: glow, uSecGlowColour: { value: GLOW_COLOUR } },
    edit(shader) {
      const pars = 'attribute float aGlow;\nvarying float vSecGlow;';
      shader.vertexShader = insertAfter(
        insertAfter(shader.vertexShader, 'common', pars),
        'begin_vertex',
        'vSecGlow = aGlow;',
      );
      shader.fragmentShader = insertAfter(
        insertAfter(
          shader.fragmentShader,
          'common',
          'uniform float uSecGlow;\nuniform vec3 uSecGlowColour;\nvarying float vSecGlow;',
        ),
        'emissivemap_fragment',
        `totalEmissiveRadiance += uSecGlowColour * (vSecGlow * uSecGlow);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.74, 0.7), vSecGlow * 0.6);`,
      );
    },
  });
}
