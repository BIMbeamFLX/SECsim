/**
 * Grey extras of the intro (extras.data.ts): every figure after the office that does not speak
 * in its scene is drawn in one matte grey instead of its texture atlas. Silhouette and animation
 * stay; the atlas is read once for its cut-out (lashes, brows, loose hair strands drop out, as
 * they did through the alpha test) and then freed. One shared material per grey value.
 */
import {
  type BufferGeometry,
  Color,
  DoubleSide,
  type Material,
  type Mesh,
  MeshStandardMaterial,
  type Object3D,
  type Texture,
} from 'three';
import { releaseMaterials } from '../player/avatar/model';
import { hashString } from '../util/random';
import type { ShotSpec, TextCue } from './engine/types';
import { EXTRAS, KEEP_COLOUR, SPEAKER_FIGURES } from './extras.data';
import { LINES } from './script/lines';
import { INTRO_SHOTS } from './shots';

/** Opacity of the atlas at a texture coordinate, 0 to 1. */
export type AlphaAt = (u: number, v: number) => number;

/** A shot as far as who speaks in it: its scene and the line keys it cues. */
type SpokenShot = Pick<ShotSpec, 'scene' | 'text'>;

/** The line key of a text cue, or null for a pause. */
function cueKey(cue: TextCue): string | null {
  if (typeof cue === 'string') return cue;
  return 'key' in cue ? cue.key : null;
}

/**
 * Figure ids that speak in one scene of the intro ('office', 'cabin', 'arrival'...): the cast
 * figures of the speakers of every line cued in a shot of that scene (shots.ts).
 */
export function speakingFigures(
  scene: string,
  shots: readonly SpokenShot[] = INTRO_SHOTS,
  lines: readonly { key: string; speaker: string | null }[] = LINES,
): Set<string> {
  const speakerOf = new Map(lines.map((l) => [l.key, l.speaker]));
  const out = new Set<string>();
  for (const shot of shots) {
    if (shot.scene !== scene) continue;
    for (const cue of shot.text ?? []) {
      const key = cueKey(cue);
      const speaker = key === null ? null : speakerOf.get(key);
      for (const figure of (speaker && SPEAKER_FIGURES[speaker]) || []) out.add(figure);
    }
  }
  return out;
}

const speaking = new Map<string, Set<string>>();

/**
 * Whether an intro figure keeps its colours in a scene (Felix, 2026-11-29: a figure is in
 * colour only where it speaks): it speaks in that scene, or is named in KEEP_COLOUR.
 */
export function keepsColour(figure: string, scene: string): boolean {
  let figures = speaking.get(scene);
  if (!figures) {
    figures = speakingFigures(scene);
    speaking.set(scene, figures);
  }
  return figures.has(figure) || KEEP_COLOUR.includes(figure);
}

/** The grey (sRGB hex) of an extra, fixed by its key. */
export function extraGrey(key: string): number {
  return EXTRAS.greys[hashString(key) % EXTRAS.greys.length];
}

/** A grey as linear RGB, as vertex colours want it. */
export function greyRgb(hex: number): [number, number, number] {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
}

const materials = new Map<number, MeshStandardMaterial>();

/** The shared matte material of one grey (double-sided like the files' atlas material). */
export function extraMaterial(hex: number): MeshStandardMaterial {
  let material = materials.get(hex);
  if (!material) {
    material = new MeshStandardMaterial({
      color: hex,
      roughness: EXTRAS.roughness,
      metalness: EXTRAS.metalness,
      side: DoubleSide,
    });
    material.name = `intro-extra-${hex.toString(16)}`;
    // Many figures wear it: their dispose leaves it alone (avatar/model.ts releaseMaterials).
    material.userData.shared = true;
    materials.set(hex, material);
  }
  return material;
}

/**
 * Triangles of `index` whose cover in the atlas is opaque: of seven samples (corners, edge
 * middles, centre) at least `minShare` reach `cut`. Without an index every three vertices are
 * one triangle.
 */
export function opaqueTriangles(
  index: ArrayLike<number> | null,
  vertexCount: number,
  uv: ArrayLike<number>,
  alphaAt: AlphaAt,
  minShare: number = EXTRAS.opaqueShareMin,
  cut: number = EXTRAS.alphaCut,
): number[] {
  const at = (k: number): number => (index ? index[k] : k);
  const count = index ? index.length : vertexCount;
  const kept: number[] = [];
  const weights = [
    [1, 0, 0], [0, 1, 0], [0, 0, 1],
    [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5],
    [1 / 3, 1 / 3, 1 / 3],
  ];
  for (let t = 0; t + 2 < count; t += 3) {
    const a = at(t);
    const b = at(t + 1);
    const c = at(t + 2);
    let opaque = 0;
    for (const [wa, wb, wc] of weights) {
      const u = uv[a * 2] * wa + uv[b * 2] * wb + uv[c * 2] * wc;
      const v = uv[a * 2 + 1] * wa + uv[b * 2 + 1] * wb + uv[c * 2 + 1] * wc;
      if (alphaAt(u, v) >= cut) opaque += 1;
    }
    if (opaque / weights.length >= minShare) kept.push(a, b, c);
  }
  return kept;
}

/**
 * Pixel column (or row) of a texture coordinate on an edge of `size` pixels, nearest: 0 to 1
 * clamps, so a card on the far atlas edge reads its own last pixel; outside it wraps.
 */
export function texelOf(u: number, size: number): number {
  const f = u >= 0 && u <= 1 ? u : u - Math.floor(u);
  return Math.min(Math.floor(f * size), size - 1);
}

/** Read the alpha of a loaded texture (nearest); null without a DOM or an image. */
export function alphaSampler(texture: Texture | null | undefined): AlphaAt | null {
  const image = texture?.image as CanvasImageSource | undefined;
  if (!texture || !image || typeof document === 'undefined') return null;
  const size = EXTRAS.alphaReadPx;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  try {
    g.drawImage(image, 0, 0, size, size);
  } catch {
    return null;
  }
  const data = g.getImageData(0, 0, size, size).data;
  const flip = texture.flipY;
  return (u: number, v: number): number => {
    const x = texelOf(u, size);
    const row = texelOf(v, size);
    const y = flip ? size - 1 - row : row;
    return data[(y * size + x) * 4 + 3] / 255;
  };
}

/** Keep only the opaque triangles of a geometry, read against an atlas. */
export function cutToAtlas(geometry: BufferGeometry, alphaAt: AlphaAt): void {
  cutGroupsToAtlas(geometry, () => alphaAt);
}

/**
 * Keep only the opaque triangles of each material group, read against that group's atlas
 * (`alphaOf` its material index; null keeps the group whole). No groups: one group, index 0.
 */
export function cutGroupsToAtlas(
  geometry: BufferGeometry,
  alphaOf: (materialIndex: number) => AlphaAt | null,
): void {
  const attribute = geometry.getAttribute('uv');
  if (!attribute) return;
  // Read through the attribute: the files store quantised (normalised integer) coordinates.
  const uv = new Float32Array(attribute.count * 2);
  for (let i = 0; i < attribute.count; i += 1) {
    uv[i * 2] = attribute.getX(i);
    uv[i * 2 + 1] = attribute.getY(i);
  }
  const index = geometry.getIndex();
  const count = index ? index.count : geometry.getAttribute('position').count;
  const groups = geometry.groups.length > 0
    ? geometry.groups
    : [{ start: 0, count, materialIndex: 0 }];
  const kept: number[] = [];
  const cut: { start: number; count: number; materialIndex: number }[] = [];
  for (const group of groups) {
    const end = Math.min(group.start + group.count, count);
    const slice: number[] = [];
    for (let k = group.start; k < end; k += 1) slice.push(index ? index.getX(k) : k);
    const alphaAt = alphaOf(group.materialIndex ?? 0);
    const out = alphaAt ? opaqueTriangles(slice, slice.length, uv, alphaAt) : slice;
    cut.push({ start: kept.length, count: out.length, materialIndex: group.materialIndex ?? 0 });
    kept.push(...out);
  }
  geometry.setIndex(kept);
  if (geometry.groups.length === 0) return;
  geometry.clearGroups();
  for (const group of cut) geometry.addGroup(group.start, group.count, group.materialIndex);
}

/** The atlas reader of a material whose map is cut out (alpha test or blending), else null. */
function cutOut(material: Material): AlphaAt | null {
  const standard = material as MeshStandardMaterial;
  if (!standard.map || !(standard.alphaTest > 0 || standard.transparent)) return null;
  return alphaSampler(standard.map);
}

/** Free a texture and its decoded image. */
export function freeTexture(texture: Texture): void {
  texture.dispose();
  (texture.image as { close?: () => void } | null)?.close?.();
}

/**
 * Draw a loaded figure as a grey extra: cut its atlas cards, put the shared grey material of
 * `key` on every mesh and free the replaced materials and textures.
 */
export function greyFigure(object: Object3D, key: string): void {
  const grey = extraMaterial(extraGrey(key));
  const old = new Set<Material>();
  object.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of list) old.add(material);
    const readers = list.map(cutOut);
    if (readers.some((reader) => reader !== null)) {
      // One material draws every group; an array draws group by group.
      const many = Array.isArray(mesh.material);
      cutGroupsToAtlas(mesh.geometry, (i) => readers[many ? i : 0] ?? null);
    }
    mesh.material = Array.isArray(mesh.material) ? list.map(() => grey) : grey;
    mesh.userData.introExtra = true;
  });
  releaseMaterials(old);
}

/** Grey a figure unless it keeps its colour in the scene; true when it went grey. */
export function dressExtra(
  object: Object3D,
  figure: string,
  scene: string,
  key: string = figure,
): boolean {
  if (keepsColour(figure, scene)) return false;
  greyFigure(object, key);
  return true;
}
