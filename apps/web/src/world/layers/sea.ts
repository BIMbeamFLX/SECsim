import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  Vector2,
} from 'three';
import { CONFIG } from '../../config';
import type { Layer, WorldContext } from '../context';

const NORMAL_MAP_SIZE = 128;
/** World size of one normal map tile, metres. */
const WAVE_TILE_M = 48;

/** Tileable wave normal map from a sum of sines; generated, no external asset. */
function createWaveNormalMap(): DataTexture {
  const size = NORMAL_MAP_SIZE;
  const waves: [number, number, number, number][] = [
    [1, 2, 0.5, 0.0],
    [3, -1, 0.3, 1.3],
    [-2, 5, 0.18, 2.1],
    [6, 4, 0.1, 0.7],
    [-7, 9, 0.06, 4.2],
    [11, -6, 0.05, 3.3],
  ];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      let dx = 0;
      let dy = 0;
      for (const [fx, fy, amplitude, phase] of waves) {
        const slope = Math.cos(fx * u + fy * v + phase) * amplitude;
        dx += slope * fx;
        dy += slope * fy;
      }
      const scale = 0.35;
      const length = Math.hypot(dx * scale, dy * scale, 1);
      const o = (y * size + x) * 4;
      data[o] = Math.round(((-dx * scale) / length) * 127.5 + 127.5);
      data[o + 1] = Math.round(((-dy * scale) / length) * 127.5 + 127.5);
      data[o + 2] = Math.round((1 / length) * 127.5 + 127.5);
      data[o + 3] = 255;
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Sea surface: one large plane at sea level with drifting procedural ripples. */
export function createSeaLayer(): Layer {
  let mesh: Mesh<PlaneGeometry, MeshStandardMaterial> | null = null;
  let normalMap: DataTexture | null = null;
  let scene: WorldContext['scene'] | null = null;
  return {
    name: 'sea',
    async init(ctx: WorldContext): Promise<void> {
      normalMap = createWaveNormalMap();
      const repeat = CONFIG.render.seaSizeM / WAVE_TILE_M;
      normalMap.repeat.set(repeat, repeat);
      const material = new MeshStandardMaterial({
        color: 0x14506e,
        roughness: 0.22,
        metalness: 0.05,
        normalMap,
        normalScale: new Vector2(0.6, 0.6),
        transparent: true,
        opacity: 0.93,
      });
      const geometry = new PlaneGeometry(CONFIG.render.seaSizeM, CONFIG.render.seaSizeM);
      geometry.rotateX(-Math.PI / 2);
      mesh = new Mesh(geometry, material);
      mesh.name = 'sea';
      mesh.position.y = ctx.data.meta.sea_level_m;
      mesh.receiveShadow = true;
      mesh.renderOrder = 1;
      scene = ctx.scene;
      scene.add(mesh);
    },
    update(_dt: number, ctx: WorldContext): void {
      if (!normalMap) return;
      normalMap.offset.set(ctx.time.elapsed * 0.012, ctx.time.elapsed * 0.02);
    },
    dispose(): void {
      if (!mesh) return;
      scene?.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
      normalMap?.dispose();
      mesh = null;
      normalMap = null;
    },
  };
}
