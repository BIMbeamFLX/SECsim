/**
 * The ship's flag: black cloth with a Bitcoin B where a skull would be, waving in the wind.
 * Geometry and motion are procedural; the emblem is drawn on a canvas.
 */
import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  type IUniform,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three';
import { extendMaterial, insertAfter, replaceChunk } from '../../../render/shader';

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

/** Black flag with an orange Bitcoin B; null where no canvas is available. */
export function drawFlagTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = '#0c0c0e';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate(0.24);
  context.fillStyle = '#f7931a';
  context.font = 'bold 236px Arial, Helvetica, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('B', 6, 10);
  for (const x of [-40, 2]) {
    context.fillRect(x, -118, 22, 44);
    context.fillRect(x, 78, 22, 44);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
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
