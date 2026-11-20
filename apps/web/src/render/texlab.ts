/**
 * Texture lab: opt-in debug layer that shows every texture set on a floor tile, a wall and a
 * triplanar boulder. Load it with ?layers=sky,texlab; it is never part of the default world.
 * The lab floats at TEXLAB_ORIGIN, clear of the terrain.
 */
import {
  BoxGeometry,
  CanvasTexture,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import type { Layer, WorldContext } from '../world/context';
import { NOISE_GLSL, TRIPLANAR_GLSL } from './noise.glsl';
import { addWorldVaryings, extendMaterial, insertAfter } from './shader';
import { TEXTURE_NAMES, type TextureSet } from './textures';

/** Centre of the lab in the local frame, metres. */
export const TEXLAB_ORIGIN = { x: 0, y: 900, z: 0 } as const;
/** Grid pitch between two samples, metres. */
export const TEXLAB_PITCH_M = 9;
const COLUMNS = 5;
const TILE_M = 6;
const WALL_HEIGHT_M = 3;

/** Local position of sample i relative to TEXLAB_ORIGIN. */
export function texlabSlot(index: number): { x: number; z: number } {
  const col = index % COLUMNS;
  const row = Math.floor(index / COLUMNS);
  const rows = Math.ceil(TEXTURE_NAMES.length / COLUMNS);
  return {
    x: (col - (COLUMNS - 1) / 2) * TEXLAB_PITCH_M,
    z: (row - (rows - 1) / 2) * TEXLAB_PITCH_M,
  };
}

function scaleUv(geometry: BufferGeometry, u: number, v: number): void {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
}

function standardMaterial(set: TextureSet): MeshStandardMaterial {
  return new MeshStandardMaterial({
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.roughnessMap,
    aoMap: set.aoMap,
    roughness: 1,
    metalness: 0,
  });
}

function triplanarMaterial(set: TextureSet): MeshStandardMaterial {
  const material = standardMaterial(set);
  material.aoMap = null;
  return extendMaterial(material, {
    key: 'texlab-triplanar',
    uniforms: { secScale: { value: 1 / set.repeatMeters } },
    edit(shader) {
      addWorldVaryings(shader);
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'common',
        `uniform float secScale;\n${NOISE_GLSL}\n${TRIPLANAR_GLSL}`,
      );
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'map_fragment',
        `vec3 secN = normalize(vSecWorldNormal);
        vec3 secW = secTriplanarWeights(secN, 6.0);
        diffuseColor.rgb = secTriplanar(map, vSecWorldPos, secW, secScale).rgb;
        diffuseColor.rgb *= 0.85 + 0.3 * secFbm3(vSecWorldPos * 0.8);`,
      );
      shader.fragmentShader = insertAfter(
        shader.fragmentShader,
        'normal_fragment_maps',
        `vec3 secBumped = secTriplanarNormal(normalMap, vSecWorldPos, secN, secW, secScale, 1.0);
        normal = normalize((viewMatrix * vec4(secBumped, 0.0)).xyz);`,
      );
    },
  });
}

function label(text: string): { sprite: Sprite; texture: Texture } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = 'rgb(8 14 24 / 75%)';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#f2f4f7';
    g.font = '600 54px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, canvas.width / 2, canvas.height / 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, toneMapped: false }));
  sprite.scale.set(4, 0.75, 1);
  return { sprite, texture };
}

/** Opt-in layer showing all texture sets; see the file comment. */
export function createTexlabLayer(): Layer {
  let root: Group | null = null;
  const owned: { dispose(): void }[] = [];
  return {
    name: 'texlab',
    async init(ctx: WorldContext): Promise<void> {
      root = new Group();
      root.name = 'texlab';
      root.position.set(TEXLAB_ORIGIN.x, TEXLAB_ORIGIN.y, TEXLAB_ORIGIN.z);
      TEXTURE_NAMES.forEach((name, index) => {
        const set = ctx.textures.get(name);
        const slot = texlabSlot(index);
        const material = standardMaterial(set);
        const tiles = TILE_M / set.repeatMeters;

        const floorGeometry = new PlaneGeometry(TILE_M, TILE_M);
        floorGeometry.rotateX(-Math.PI / 2);
        scaleUv(floorGeometry, tiles, tiles);
        const floor = new Mesh(floorGeometry, material);
        floor.position.set(slot.x, 0, slot.z);
        floor.receiveShadow = true;

        const wallGeometry = new PlaneGeometry(TILE_M, WALL_HEIGHT_M);
        scaleUv(wallGeometry, tiles, WALL_HEIGHT_M / set.repeatMeters);
        const wall = new Mesh(wallGeometry, material);
        wall.position.set(slot.x, WALL_HEIGHT_M / 2, slot.z - TILE_M / 2);
        wall.castShadow = true;
        wall.receiveShadow = true;

        const rockMaterial = triplanarMaterial(set);
        const rock = new Mesh(new IcosahedronGeometry(0.8, 3), rockMaterial);
        rock.scale.set(1.2, 0.85, 1);
        rock.position.set(slot.x + 1.6, 0.55, slot.z - 1.2);
        rock.castShadow = true;
        rock.receiveShadow = true;
        const box = new Mesh(new BoxGeometry(1, 1, 1), rockMaterial);
        box.position.set(slot.x - 1.8, 0.5, slot.z - 1.4);
        box.rotation.y = 0.5;
        box.castShadow = true;
        box.receiveShadow = true;

        const tag = label(name);
        tag.sprite.position.set(slot.x, WALL_HEIGHT_M + 0.6, slot.z - TILE_M / 2);
        root?.add(floor, wall, rock, box, tag.sprite);
        owned.push(
          floorGeometry,
          wallGeometry,
          rock.geometry,
          box.geometry,
          material,
          rockMaterial,
          tag.texture,
          tag.sprite.material as Material,
        );
      });
      ctx.scene.add(root);
    },
    dispose(): void {
      root?.removeFromParent();
      root = null;
      for (const item of owned) item.dispose();
      owned.length = 0;
    },
  };
}
