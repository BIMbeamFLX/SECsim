import { Group } from 'three';
import { APP_BASE, ASSET_BASE } from '../../assets';
import type { Layer, WorldContext } from '../context';
import { worldBaseUrl } from '../load';
import {
  loadCollage,
  patchOffset,
  prefetchCollage,
  type LoadedCollage,
} from './backdrop/collage';
import { loadBackdrop, sharesOrigin } from './backdrop/format';
import { buildIsland, type BackdropIsland, type IslandKind } from './backdrop/island';
import { registerIslandControl, type IslandControl } from './backdrop/switch';

export { BACKDROP_TIERS, terrainEdge } from './backdrop/island';

/** Island the game shows: ?island=real forces the real Madeira, for comparison shots. */
export function preferredIsland(search: string): IslandKind {
  return new URLSearchParams(search).get('island') === 'real' ? 'real' : 'collage';
}

/**
 * Distant scenery: the island around the bay with its cloud bank, roads and night lights.
 * The game shows the compact collage island (public/world-collage/, tools/bake/collage) and
 * falls back to the real island (backdrop.json, tools/bake/backdrop.py) if it was not baked.
 * The intro switches between both through islandControl (backdrop/switch.ts). Land only and
 * without collision.
 */
export function createBackdropLayer(): Layer {
  // The layers before this one build while the collage files download.
  if (typeof window !== 'undefined') {
    const search = window.location.search;
    const world = new URLSearchParams(search).get('world');
    if (preferredIsland(search) === 'collage' && !world) prefetchCollage(ASSET_BASE);
  }
  let root: Group | null = null;
  let scene: WorldContext['scene'] | null = null;
  let context: WorldContext | null = null;
  let collage: LoadedCollage | null = null;
  let shown: BackdropIsland | null = null;
  const islands = new Map<IslandKind, BackdropIsland>();
  const building = new Map<IslandKind, Promise<BackdropIsland | null>>();
  let realBase = '';

  async function buildKind(kind: IslandKind): Promise<BackdropIsland | null> {
    const ctx = context;
    if (!ctx || !root) return null;
    if (kind === 'collage') {
      if (!collage) return null;
      return buildIsland(ctx, {
        kind,
        grid: collage.grid,
        town: collage.town,
        cover: collage.cover,
        maps: collage.maps,
        roads: collage.roads,
        cores: collage.patches.map((p) => p.core),
      });
    }
    const loaded = await loadBackdrop(realBase);
    if (!loaded || !sharesOrigin(loaded.meta, ctx.data.meta.origin)) return null;
    return buildIsland(ctx, { kind, grid: loaded.grid, town: loaded.town, cover: null,
      roads: null });
  }

  function islandOf(kind: IslandKind): Promise<BackdropIsland | null> {
    const built = islands.get(kind);
    if (built) return Promise.resolve(built);
    let pending = building.get(kind);
    if (!pending) {
      pending = buildKind(kind).then((island) => {
        building.delete(kind);
        if (island && root) {
          islands.set(kind, island);
          island.root.visible = false;
          root.add(island.root);
        }
        return island;
      });
      building.set(kind, pending);
    }
    return pending;
  }

  function showIsland(island: BackdropIsland): void {
    for (const other of islands.values()) other.root.visible = other === island;
    shown = island;
    if (context) island.update(context);
  }

  const control: IslandControl = {
    get shown(): IslandKind {
      return shown?.kind ?? 'real';
    },
    get kinds(): IslandKind[] {
      return collage ? ['real', 'collage'] : ['real'];
    },
    async show(kind: IslandKind): Promise<boolean> {
      const island = await islandOf(kind);
      if (!island) return false;
      showIsland(island);
      return true;
    },
    select(kind: IslandKind): boolean {
      const island = islands.get(kind);
      if (!island) return false;
      if (island !== shown) showIsland(island);
      return true;
    },
    release(kind: IslandKind): void {
      const island = islands.get(kind);
      if (!island || island === shown) return;
      islands.delete(kind);
      island.dispose();
    },
    groundAt(kind: IslandKind, x: number, z: number): number | null {
      return islands.get(kind)?.groundAt(x, z) ?? null;
    },
    patchOffset(name: string): [number, number] {
      return collage ? patchOffset(collage.patches, name) : [0, 0];
    },
  };

  return {
    name: 'backdrop',
    async init(ctx: WorldContext): Promise<void> {
      context = ctx;
      realBase = worldBaseUrl(window.location.search, ctx.assetBaseUrl, APP_BASE);
      root = new Group();
      root.name = 'backdrop';
      const wanted = preferredIsland(window.location.search);
      collage =
        wanted === 'collage'
          ? await loadCollage(ctx.assetBaseUrl, ctx.data.meta.origin).catch((error: unknown) => {
              console.warn('backdrop: collage island unreadable, showing the real one', error);
              return null;
            })
          : null;
      const first = await islandOf(collage ? 'collage' : 'real');
      if (!first) {
        console.warn('backdrop: no backdrop for this world, distant scenery is off');
        root = null;
        return;
      }
      showIsland(first);
      scene = ctx.scene;
      scene.add(root);
      registerIslandControl(scene, control);
    },
    update(_dt: number, ctx: WorldContext): void {
      shown?.update(ctx);
    },
    dispose(): void {
      if (scene) registerIslandControl(scene, null);
      root?.removeFromParent();
      for (const island of islands.values()) island.dispose();
      islands.clear();
      building.clear();
      shown = null;
      root = null;
      scene = null;
      context = null;
      collage = null;
    },
  };
}
