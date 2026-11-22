/**
 * Far passers-by: one instanced, camera-facing quad per person, drawn from the figure's impostor
 * atlas (8 view directions x walk phases, idle, sit). The atlas carries albedo, a tint mask and a
 * view-space normal, so far people take the same tints as near ones and the sun shades them.
 * One draw call per figure; lit by the scene through MeshStandardMaterial.
 */
import {
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshStandardMaterial,
  type Texture,
  Vector4,
} from 'three';
import { extendMaterial, insertAfter, replaceChunk } from '../../../render/shader';
import type { ImpostorLayout } from './library';

/** Per-instance data of the far people of one figure. */
export interface ImpostorBatch {
  mesh: Mesh<InstancedBufferGeometry, MeshStandardMaterial>;
  capacity: number;
  /** x, y, z, yaw */
  position: InstancedBufferAttribute;
  /** atlas column, scale */
  cell: InstancedBufferAttribute;
  top: InstancedBufferAttribute;
  bottom: InstancedBufferAttribute;
  skin: InstancedBufferAttribute;
  count: number;
  dispose(): void;
}

const VERTEX_PARS = /* glsl */ `
attribute vec4 aSecPos;
attribute vec2 aSecCell;
attribute vec3 aSecTop;
attribute vec3 aSecBottom;
attribute vec3 aSecSkin;
uniform vec4 uSecAlbedo;
uniform vec4 uSecMask;
uniform vec4 uSecNormal;
varying vec2 vSecAlbedoUv;
varying vec2 vSecMaskUv;
varying vec2 vSecNormalUv;
varying vec3 vSecRight;
varying vec3 vSecFacing;
varying vec3 vSecTop;
varying vec3 vSecBottom;
varying vec3 vSecSkin;
`;

// uSecAlbedo / uSecMask / uSecNormal: block origin (x, y) and cell size (w, h) in atlas units.
const VERTEX_BODY = /* glsl */ `
vec2 secToCam = cameraPosition.xz - aSecPos.xz;
secToCam /= max(length(secToCam), 1e-4);
vSecFacing = vec3(secToCam.x, 0.0, secToCam.y);
vSecRight = vec3(secToCam.y, 0.0, -secToCam.x);
float secYaw = aSecPos.w;
float secLocalX = secToCam.x * cos(secYaw) - secToCam.y * sin(secYaw);
float secLocalZ = secToCam.x * sin(secYaw) + secToCam.y * cos(secYaw);
float secRow = mod(floor(atan(secLocalX, secLocalZ) / 0.785398 + 0.5) + 8.0, 8.0);
vec2 secLocal = vec2(uv.x, 1.0 - uv.y);
vSecAlbedoUv = vec2(uSecAlbedo.x + (aSecCell.x + secLocal.x) * uSecAlbedo.z,
  1.0 - (uSecAlbedo.y + (secRow + secLocal.y) * uSecAlbedo.w));
vSecMaskUv = vec2(uSecMask.x + (aSecCell.x + secLocal.x) * uSecMask.z,
  1.0 - (uSecMask.y + (secRow + secLocal.y) * uSecMask.w));
vSecNormalUv = vec2(uSecNormal.x + (aSecCell.x + secLocal.x) * uSecNormal.z,
  1.0 - (uSecNormal.y + (secRow + secLocal.y) * uSecNormal.w));
vSecTop = aSecTop;
vSecBottom = aSecBottom;
vSecSkin = aSecSkin;
vec3 transformed = aSecPos.xyz + vSecRight * position.x * aSecCell.y
  + vec3(0.0, position.y * aSecCell.y, 0.0);
`;

const FRAGMENT_PARS = /* glsl */ `
uniform sampler2D uSecAtlas;
varying vec2 vSecAlbedoUv;
varying vec2 vSecMaskUv;
varying vec2 vSecNormalUv;
varying vec3 vSecRight;
varying vec3 vSecFacing;
varying vec3 vSecTop;
varying vec3 vSecBottom;
varying vec3 vSecSkin;
`;

const FRAGMENT_ALBEDO = /* glsl */ `
vec4 secAlbedo = texture2D(uSecAtlas, vSecAlbedoUv);
vec3 secMask = texture2D(uSecAtlas, vSecMaskUv).rgb;
float secSum = secMask.r + secMask.g + secMask.b;
if (secSum > 1.0) secMask /= secSum;
vec3 secTint = vec3(1.0 - min(secSum, 1.0)) + secMask.r * vSecTop + secMask.g * vSecBottom
  + secMask.b * vSecSkin;
diffuseColor.rgb *= sRGBTransferEOTF(vec4(secAlbedo.rgb, 1.0)).rgb * secTint;
diffuseColor.a *= secAlbedo.a;
`;

const FRAGMENT_NORMAL = /* glsl */ `
vec2 secXy = texture2D(uSecAtlas, vSecNormalUv).rg * 2.0 - 1.0;
float secZ = sqrt(max(0.0, 1.0 - dot(secXy, secXy)));
vec3 secWorldNormal = secXy.x * vSecRight + vec3(0.0, secXy.y, 0.0) + secZ * vSecFacing;
normal = normalize((viewMatrix * vec4(secWorldNormal, 0.0)).xyz);
`;

/** Unit quad, bottom centre at the origin, scaled to the atlas box in the vertex shader. */
function quad(layout: ImpostorLayout): InstancedBufferGeometry {
  const { width, height, bottom } = layout.box_m;
  const geometry = new InstancedBufferGeometry();
  const x0 = -width / 2;
  const x1 = width / 2;
  const y0 = bottom;
  const y1 = bottom + height;
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0], 3),
  );
  geometry.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

/** Block origin (x, y) and cell size (w, h) in atlas units, rows counted from the top. */
function block(layout: ImpostorLayout, name: 'albedo' | 'mask' | 'normal'): Vector4 {
  const { origin, cell } = layout[name];
  return new Vector4(origin[0] / 1024, origin[1] / 1024, cell[0] / 1024, cell[1] / 1024);
}

/** Build the instanced far batch of one figure. */
export function createImpostorBatch(
  name: string,
  atlas: Texture,
  layout: ImpostorLayout,
  capacity: number,
): ImpostorBatch {
  const geometry = quad(layout);
  const attribute = (size: number): InstancedBufferAttribute => {
    const a = new InstancedBufferAttribute(new Float32Array(capacity * size), size);
    a.setUsage(DynamicDrawUsage);
    return a;
  };
  const position = attribute(4);
  const cell = attribute(2);
  const top = attribute(3);
  const bottom = attribute(3);
  const skin = attribute(3);
  geometry.setAttribute('aSecPos', position);
  geometry.setAttribute('aSecCell', cell);
  geometry.setAttribute('aSecTop', top);
  geometry.setAttribute('aSecBottom', bottom);
  geometry.setAttribute('aSecSkin', skin);
  geometry.instanceCount = 0;
  const material = new MeshStandardMaterial({
    roughness: 0.85,
    metalness: 0,
    alphaTest: 0.5,
    side: DoubleSide,
  });
  material.alphaToCoverage = true;
  material.name = 'crowd-impostor';
  extendMaterial(material, {
    key: 'sec-crowd-impostor',
    uniforms: {
      uSecAtlas: { value: atlas },
      uSecAlbedo: { value: block(layout, 'albedo') },
      uSecMask: { value: block(layout, 'mask') },
      uSecNormal: { value: block(layout, 'normal') },
    },
    edit(shader) {
      let vertex = insertAfter(shader.vertexShader, 'common', VERTEX_PARS);
      vertex = replaceChunk(vertex, 'begin_vertex', VERTEX_BODY);
      shader.vertexShader = vertex;
      let fragment = insertAfter(shader.fragmentShader, 'common', FRAGMENT_PARS);
      fragment = replaceChunk(fragment, 'map_fragment', FRAGMENT_ALBEDO);
      fragment = insertAfter(fragment, 'normal_fragment_maps', FRAGMENT_NORMAL);
      shader.fragmentShader = fragment;
    },
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = `crowd-impostors-${name}`;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return {
    mesh,
    capacity,
    position,
    cell,
    top,
    bottom,
    skin,
    count: 0,
    dispose(): void {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** Write one far person into the batch; returns false when the batch is full. */
export function pushImpostor(
  batch: ImpostorBatch,
  x: number,
  y: number,
  z: number,
  yaw: number,
  column: number,
  scale: number,
  tints: { top: readonly number[]; bottom: readonly number[]; skin: readonly number[] },
): boolean {
  const i = batch.count;
  if (i >= batch.capacity) return false;
  batch.position.setXYZW(i, x, y, z, yaw);
  batch.cell.setXY(i, column, scale);
  batch.top.setXYZ(i, tints.top[0], tints.top[1], tints.top[2]);
  batch.bottom.setXYZ(i, tints.bottom[0], tints.bottom[1], tints.bottom[2]);
  batch.skin.setXYZ(i, tints.skin[0], tints.skin[1], tints.skin[2]);
  batch.count = i + 1;
  return true;
}

/** Upload the instances written since the last commit. */
export function commitImpostors(batch: ImpostorBatch): void {
  batch.mesh.geometry.instanceCount = batch.count;
  batch.mesh.visible = batch.count > 0;
  for (const attribute of [batch.position, batch.cell, batch.top, batch.bottom, batch.skin]) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, batch.count * attribute.itemSize);
    attribute.needsUpdate = true;
  }
}
