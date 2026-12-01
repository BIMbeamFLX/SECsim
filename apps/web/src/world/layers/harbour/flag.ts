/**
 * The ship's flag: black cloth with the cohort's logo (the Sovereign Engineering ship, see
 * ../../soveng-logo.ts) in Bitcoin orange where a skull would be, waving in the wind.
 * Geometry and motion are procedural; the emblem is drawn on a canvas.
 */
import {
  BufferGeometry,
  type CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  type IUniform,
  Mesh,
  MeshStandardMaterial,
} from 'three';
import { type Art2dKey } from '../../../art2d';
import { extendMaterial, insertAfter, replaceChunk } from '../../../render/shader';
import { paintedTexture } from '../../painted';
import { drawSovengLogo } from '../../soveng-logo';

/** Size of the flag, metres. */
export const FLAG = { widthM: 4.6, heightM: 2.9 } as const;

/**
 * Cloth in the local xy plane: the hoist runs down from the origin, the fly points to +x.
 * uv.x is 0 at the hoist and 1 at the free end.
 */
export function buildFlagGeometry(
  widthM: number = FLAG.widthM,
  heightM: number = FLAG.heightM,
  columns = 20,
  rows = 8,
): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    for (let col = 0; col <= columns; col += 1) {
      const u = col / columns;
      const v = 1 - row / rows;
      positions.push(u * widthM, (v - 1) * heightM, 0);
      normals.push(0, 0, 1);
      uvs.push(u, v);
    }
  }
  const stride = columns + 1;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const a = row * stride + col;
      indices.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** The black sailcloth of Zarco's Drift (art2d.ts, ORDERS-b3.md A1): weave, salt, frayed fly. */
export const FLAG_CLOTH_ART: Art2dKey = 'world-flag-cloth';

/** Canvas of the flag, pixels: the 8:5 of the cloth picture, at half its size. */
export const FLAG_CANVAS = { width: 512, height: 320 } as const;

/**
 * Paint the flag: the painted cloth (or plain black until it loads, or when it fails), then
 * the cohort's logo in Bitcoin orange in the empty centre.
 */
export function paintFlag(g: CanvasRenderingContext2D, image: CanvasImageSource | null): void {
  const { width, height } = FLAG_CANVAS;
  if (image) g.drawImage(image, 0, 0, width, height);
  else {
    g.fillStyle = '#0c0c0e';
    g.fillRect(0, 0, width, height);
  }
  drawSovengLogo(g, width / 2, height / 2, 264, '#f7931a');
}

/** Black flag with the cohort's logo in orange; null where no canvas is available. */
export function drawFlagTexture(): CanvasTexture | null {
  return paintedTexture(FLAG_CLOTH_ART, FLAG_CANVAS.width, FLAG_CANVAS.height, paintFlag);
}

const FLAG_VERTEX_PARS = /* glsl */ `
uniform float uSecTime;
uniform float uSecFlagSpeed;
float secFlagPhase() {
  return uv.x * 7.5 - uSecTime * uSecFlagSpeed + uv.y * 1.4;
}`;

const FLAG_NORMAL = /* glsl */ `
{
  float secPhase = secFlagPhase();
  float secSlope = (cos(secPhase) * 0.2 + cos(secPhase * 2.3 + 1.7) * 0.16) * 7.5 * uv.x
    / ${FLAG.widthM.toFixed(2)};
  objectNormal = normalize(vec3(-secSlope * 1.6, 0.0, 1.0));
}`;

const FLAG_VERTEX = /* glsl */ `
{
  float secPhase = secFlagPhase();
  float secReach = uv.x;
  transformed.z += (sin(secPhase) * 0.2 + sin(secPhase * 2.3 + 1.7) * 0.07) * secReach * 1.6;
  transformed.y -= secReach * secReach * 0.35 + cos(secPhase * 0.6) * 0.07 * secReach;
  transformed.x -= secReach * 0.25;
}`;

const FLAG_MAP = /* glsl */ `
#ifdef USE_MAP
  vec2 secFlagUv = gl_FrontFacing ? vMapUv : vec2(1.0 - vMapUv.x, vMapUv.y);
  diffuseColor *= texture2D(map, secFlagUv);
#endif`;

/** Flag mesh; time in seconds drives the waves, speed their travel in radians per second. */
export function createFlag(time: IUniform<number>, speed: IUniform<number>): Mesh {
  const map = drawFlagTexture();
  const material = new MeshStandardMaterial({
    color: map ? 0xffffff : 0x0c0c0e,
    map,
    roughness: 0.92,
    metalness: 0,
    side: DoubleSide,
  });
  material.name = 'ship-flag';
  extendMaterial(material, {
    key: 'ship-flag',
    uniforms: { uSecTime: time, uSecFlagSpeed: speed },
    edit(shader) {
      let vertex = insertAfter(shader.vertexShader, 'common', FLAG_VERTEX_PARS);
      vertex = insertAfter(vertex, 'beginnormal_vertex', FLAG_NORMAL);
      shader.vertexShader = insertAfter(vertex, 'begin_vertex', FLAG_VERTEX);
      shader.fragmentShader = replaceChunk(shader.fragmentShader, 'map_fragment', FLAG_MAP);
    },
  });
  const mesh = new Mesh(buildFlagGeometry(), material);
  mesh.name = 'ship-flag';
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Free the geometry, material and texture of a flag. */
export function disposeFlag(flag: Mesh): void {
  const material = flag.material as MeshStandardMaterial;
  material.map?.dispose();
  material.dispose();
  flag.geometry.dispose();
  flag.removeFromParent();
}
