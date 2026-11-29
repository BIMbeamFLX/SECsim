/** Pure helpers of the assets view: folders, names, filters, sorting. No DOM. */
import type { AssetFile } from '../api';

/** Sort orders of the asset list. */
export type AssetSort = 'name' | 'size' | 'triangles';

/** Filters of the asset list. */
export interface AssetFilter {
  kind: string;
  folder: string;
  text: string;
  rigged: boolean;
  animated: boolean;
  noLicence: boolean;
  sort: AssetSort;
}

/** Root that a folder hangs from, so a name can be the rest of the path. */
function rootOf(path: string): { folder: string; rest: string } {
  const p = path.split('/');
  if (p[0] === 'assets' && p[1] === 'models' && p.length > 3) {
    return { folder: p[2], rest: p.slice(3).join('/') };
  }
  if (p[0] === 'assets' && p.length > 2) return { folder: p[1], rest: p.slice(2).join('/') };
  if (p[0] === 'models' && p.length > 2) {
    return { folder: `models/${p[1]}`, rest: p.slice(2).join('/') };
  }
  return { folder: p.length > 1 ? p[0] : '', rest: p.slice(p.length > 1 ? 1 : 0).join('/') };
}

/**
 * Folder of an asset: the second path segment under assets/models (cast, roster, ...), else
 * the segment under assets (textures, hdri, ...), else 'models/<dir>' for the old models dir.
 */
export function folderOf(path: string): string {
  return rootOf(path).folder;
}

/** Display name: the path below its folder, e.g. 'pablo/lod0.glb'. */
export function nameOf(path: string): string {
  return rootOf(path).rest;
}

/** File extension, lower case, without the dot. */
export function extOf(path: string): string {
  const dot = path.lastIndexOf('.');
  return dot < 0 ? '' : path.slice(dot + 1).toLowerCase();
}

/** Does the asset pass the filter? */
export function matches(a: AssetFile, f: AssetFilter): boolean {
  if (f.kind && a.kind !== f.kind) return false;
  if (f.folder && folderOf(a.path) !== f.folder) return false;
  if (f.rigged && !(a.glb && a.glb.joints > 0)) return false;
  if (f.animated && !(a.glb && a.glb.clips.length > 0)) return false;
  if (f.noLicence && !(a.glb && !a.glb.copyright.trim())) return false;
  const q = f.text.trim().toLowerCase();
  if (q && !a.path.toLowerCase().includes(q)
    && !(a.glb?.clips.some((c) => c.toLowerCase().includes(q)) ?? false)) return false;
  return true;
}

/** Filtered and sorted copy of `assets`. */
export function filterAssets(assets: readonly AssetFile[], f: AssetFilter): AssetFile[] {
  const out = assets.filter((a) => matches(a, f));
  const byName = (a: AssetFile, b: AssetFile) => a.path.localeCompare(b.path);
  if (f.sort === 'size') out.sort((a, b) => b.bytes - a.bytes || byName(a, b));
  else if (f.sort === 'triangles') {
    out.sort((a, b) => (b.glb?.triangles ?? -1) - (a.glb?.triangles ?? -1) || byName(a, b));
  } else out.sort((a, b) => folderOf(a.path).localeCompare(folderOf(b.path)) || byName(a, b));
  return out;
}

/** Count and bytes per kind. */
export function summary(assets: readonly AssetFile[]): Map<string, { n: number; bytes: number }> {
  const out = new Map<string, { n: number; bytes: number }>();
  for (const a of assets) {
    const row = out.get(a.kind) ?? { n: 0, bytes: 0 };
    row.n++;
    row.bytes += a.bytes;
    out.set(a.kind, row);
  }
  return out;
}

/** Folders with their file counts; assets/models folders first, then the rest, by name. */
export function folders(assets: readonly AssetFile[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const a of assets) counts.set(folderOf(a.path), (counts.get(folderOf(a.path)) ?? 0) + 1);
  const models = new Set(assets.filter((a) => a.path.startsWith('assets/models/'))
    .map((a) => folderOf(a.path)));
  const model = (f: string) => models.has(f);
  return [...counts].sort(([a], [b]) => Number(model(b)) - Number(model(a)) || a.localeCompare(b));
}
