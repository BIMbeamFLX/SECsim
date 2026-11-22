/**
 * Crowd figures from public/assets/models/crowd (tools/blender/asset_crowd_*.py): manifests,
 * the skinned LOD files (meshopt) and the impostor atlases. The pure helpers (manifest checks,
 * tints, atlas cells) are tested in node; loadCrowdLibrary needs a browser.
 */
import {
  type AnimationClip,
  type Bone,
  Color,
  ImageBitmapLoader,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  NoColorSpace,
  type Object3D,
  type SkinnedMesh,
  Texture,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Quality } from '../../../config';
import { hashInt } from '../../../util/random';

/** Folder of the crowd figures below the app base URL. */
export const CROWD_DIR = 'assets/models/crowd/';

/** Tint regions, in the order of the _REGION attribute (value * 4). */
export const REGION_SLOTS = ['fixed', 'top', 'bottom', 'skin'] as const;
export type TintRegion = 'top' | 'bottom' | 'skin';

/** Layout of an impostor atlas, pixel origins at 1024 from the top left. */
export interface ImpostorLayout {
  files: Record<string, string>;
  directions: number;
  columns: string[];
  albedo: { origin: [number, number]; cell: [number, number] };
  mask: { origin: [number, number]; cell: [number, number] };
  normal: { origin: [number, number]; cell: [number, number] };
  box_m: { width: number; height: number; bottom: number };
}

/** manifest.json of one figure (snake_case, as written by asset_crowd_pack.py). */
export interface FigureManifest {
  name: string;
  title: string;
  author: string;
  source: string;
  license: string;
  sex: 'm' | 'f';
  height_m: number;
  triangles: { lod0: number; lod1: number };
  clips: Record<string, { seconds: number; fps: number; loop: boolean }>;
  walk_speed_mps: number;
  seat: { height_m: number; point: [number, number, number] } | null;
  tints: {
    default: Partial<Record<TintRegion, string>>;
    linked: boolean;
    palettes: Partial<Record<TintRegion, string[]>>;
  };
  impostor: ImpostorLayout;
  files: Record<string, { bytes: number; sha256: string }>;
}

/** Index manifest.json of the folder. */
export interface CrowdIndex {
  version: number;
  figures: string[];
}

/** Throw unless value looks like a figure manifest; returns it typed. */
export function checkFigureManifest(value: unknown): FigureManifest {
  const m = value as Partial<FigureManifest> | null;
  const fail = (what: string): never => {
    throw new Error(`crowd manifest ${m?.name ?? '?'}: ${what}`);
  };
  if (!m || typeof m !== 'object') return fail('not an object');
  if (typeof m.name !== 'string' || !/^[a-z0-9_]+$/.test(m.name)) fail('bad name');
  if (!m.clips?.walk || !m.clips.idle) fail('needs idle and walk clips');
  if (!(typeof m.walk_speed_mps === 'number' && m.walk_speed_mps > 0.3)) fail('bad walk speed');
  if (!m.triangles || !(m.triangles.lod0 > 0) || !(m.triangles.lod1 > 0)) fail('no triangles');
  if (!m.impostor?.columns?.includes('idle') || m.impostor.directions !== 8) fail('bad impostor');
  if (!m.tints?.default) fail('no default tints');
  if (m.clips?.sit && !m.seat) fail('sit clip without seat');
  return m as FigureManifest;
}

/** '#rrggbb' -> linear RGB triple. */
export function hexToLinear(hex: string): [number, number, number] {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
}

/** Linear tints per region for one person: default colours or picks from the palettes. */
export function pickTints(
  manifest: FigureManifest,
  seed: number,
): Record<TintRegion, [number, number, number]> {
  const out = {} as Record<TintRegion, [number, number, number]>;
  const regions: TintRegion[] = ['top', 'bottom', 'skin'];
  regions.forEach((region, i) => {
    const fallback = manifest.tints.default[region] ?? '#ffffff';
    const palette = manifest.tints.palettes[region];
    // One person in five keeps the source colours of the clothes.
    const keep = region !== 'skin' && hashInt(seed ^ 0x51ed) % 5 === 0;
    const hex =
      !palette || palette.length === 0 || keep
        ? fallback
        : palette[hashInt(seed + i * 7919) % palette.length];
    out[region] = hexToLinear(hex);
  });
  if (manifest.tints.linked) out.bottom = out.top;
  return out;
}

/** Impostor row for the camera seen from a figure: 0 front, 2 its left, 4 back. */
export function directionRow(
  figureYaw: number,
  toCameraX: number,
  toCameraZ: number,
  rows = 8,
): number {
  const localX = toCameraX * Math.cos(figureYaw) - toCameraZ * Math.sin(figureYaw);
  const localZ = toCameraX * Math.sin(figureYaw) + toCameraZ * Math.cos(figureYaw);
  const angle = Math.atan2(localX, localZ);
  return (((Math.round(angle / ((Math.PI * 2) / rows)) % rows) + rows) % rows) | 0;
}

/** Atlas column of a walk phase 0..1 (8 phases), or of idle and sit. */
export function impostorColumn(layout: ImpostorLayout, pose: 'walk' | 'idle' | 'sit',
  phase = 0): number {
  if (pose !== 'walk') return Math.max(0, layout.columns.indexOf(pose));
  const phases = layout.columns.filter((c) => c.startsWith('walk')).length;
  const k = Math.floor((((phase % 1) + 1) % 1) * phases) % phases;
  return layout.columns.indexOf(`walk${k}`);
}

/** UV rectangle (u0, v0, u1, v1; v up, rows flipped at decode) of an atlas block cell. */
export function cellRect(
  layout: ImpostorLayout,
  block: 'albedo' | 'mask' | 'normal',
  column: number,
  row: number,
): [number, number, number, number] {
  const { origin, cell } = layout[block];
  const x0 = origin[0] + column * cell[0];
  const y0 = origin[1] + row * cell[1];
  return [x0 / 1024, 1 - (y0 + cell[1]) / 1024, (x0 + cell[0]) / 1024, 1 - y0 / 1024];
}

/**
 * Atlas size used per tier. High stays at 512 as well: beyond nearM a figure covers at most
 * about 40 px, and 19 atlases at 1024 hold about 100 MB of GPU memory against 25 MB at 512.
 * The 1024 files stay in the build for a later choice.
 */
export function impostorSize(_quality: Quality): '512' | '1024' {
  return '512';
}

/** One loaded figure. */
export interface CrowdFigure {
  manifest: FigureManifest;
  /** LOD0 scene (armature and skinned mesh) to clone per person. */
  scene: Object3D;
  clips: Map<string, AnimationClip>;
  /** LOD1: geometry plus what binds it to a clone of the LOD0 skeleton. */
  lod1: { mesh: SkinnedMesh; boneNames: string[]; boneInverses: Matrix4[]; bindMatrix: Matrix4 };
  atlas: Texture;
  dispose(): void;
}

function firstSkinned(root: Object3D): SkinnedMesh {
  let found: SkinnedMesh | null = null;
  root.traverse((child) => {
    if (!found && (child as SkinnedMesh).isSkinnedMesh) found = child as SkinnedMesh;
  });
  if (!found) throw new Error('crowd figure without a skinned mesh');
  return found;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return (await response.json()) as T;
}

function loadAtlas(url: string, anisotropy: number): Promise<Texture> {
  const loader = new ImageBitmapLoader();
  // Rows flipped at decode (v up) and colours kept under transparent texels.
  loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' });
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (bitmap) => {
        const texture = new Texture(bitmap as ImageBitmap);
        texture.flipY = false;
        texture.colorSpace = NoColorSpace;
        texture.premultiplyAlpha = false;
        texture.magFilter = LinearFilter;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.anisotropy = anisotropy;
        texture.needsUpdate = true;
        resolve(texture);
      },
      undefined,
      reject,
    );
  });
}

/** Options of loadCrowdLibrary. */
export interface CrowdLibraryOptions {
  baseUrl: string;
  quality: Quality;
  anisotropy: number;
  /** Load at most this many figures (index order). */
  limit: number;
}

/** Load the figures listed in the crowd index; missing files skip a figure, never the layer. */
export async function loadCrowdLibrary(options: CrowdLibraryOptions): Promise<CrowdFigure[]> {
  const base = `${options.baseUrl}${CROWD_DIR}`;
  let index: CrowdIndex;
  try {
    index = await fetchJson<CrowdIndex>(`${base}manifest.json`);
  } catch {
    return [];
  }
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const size = impostorSize(options.quality);
  const names = index.figures.slice(0, options.limit);
  const loaded = await Promise.all(
    names.map(async (name): Promise<CrowdFigure | null> => {
      try {
        const folder = `${base}${name}/`;
        const manifest = checkFigureManifest(await fetchJson(`${folder}manifest.json`));
        const [lod0, lod1, atlas] = await Promise.all([
          loader.loadAsync(`${folder}lod0.glb`),
          loader.loadAsync(`${folder}lod1.glb`),
          loadAtlas(`${folder}${manifest.impostor.files[size]}`, options.anisotropy),
        ]);
        lod0.scene.updateMatrixWorld(true);
        lod1.scene.updateMatrixWorld(true);
        const far = firstSkinned(lod1.scene);
        const near = firstSkinned(lod0.scene);
        return {
          manifest,
          scene: lod0.scene,
          clips: new Map(lod0.animations.map((clip) => [clip.name, clip])),
          lod1: {
            mesh: far,
            boneNames: far.skeleton.bones.map((bone: Bone) => bone.name),
            boneInverses: far.skeleton.boneInverses.map((m) => m.clone()),
            bindMatrix: far.bindMatrix.clone(),
          },
          atlas,
          dispose(): void {
            near.geometry.dispose();
            far.geometry.dispose();
            atlas.dispose();
            (atlas.image as ImageBitmap | null)?.close?.();
          },
        };
      } catch (error) {
        console.warn(`crowd figure ${name} skipped:`, error);
        return null;
      }
    }),
  );
  return loaded.filter((figure): figure is CrowdFigure => figure !== null);
}
