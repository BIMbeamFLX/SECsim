import { LAYER_NAMES, type LayerName } from '../../config';
import type { Layer } from '../context';
import { createBackdropLayer } from './backdrop';
import { createBuildingsLayer } from './buildings';
import { createCrowdLayer } from './crowd';
import { createHarbourLayer } from './harbour';
import { createLandmarksLayer } from './landmarks';
import { createMarkersLayer } from './markers';
import { createPropsLayer } from './props';
import { createRoadsLayer } from './roads';
import { createSeaLayer } from './sea';
import { createSkyLayer } from './sky';
import { createTerrainLayer } from './terrain';
import { createTrafficLayer } from './traffic';
import { createVegetationLayer } from './vegetation';

export { LAYER_NAMES, type LayerName } from '../../config';

const FACTORIES: Record<LayerName, () => Layer> = {
  sky: createSkyLayer,
  terrain: createTerrainLayer,
  backdrop: createBackdropLayer,
  sea: createSeaLayer,
  harbour: createHarbourLayer,
  buildings: createBuildingsLayer,
  landmarks: createLandmarksLayer,
  roads: createRoadsLayer,
  vegetation: createVegetationLayer,
  props: createPropsLayer,
  crowd: createCrowdLayer,
  traffic: createTrafficLayer,
  markers: createMarkersLayer,
};

/** Opt-in layers that are never part of the default set, loaded on first use. */
const EXTRA_FACTORIES: Record<string, () => Promise<Layer>> = {
  texlab: async () => (await import('../../render/texlab')).createTexlabLayer(),
};

/** Names accepted by createLayers: the world layers plus opt-in debug layers. */
export function knownLayerNames(): string[] {
  return [...LAYER_NAMES, ...Object.keys(EXTRA_FACTORIES)];
}

/**
 * World layers in their fixed init and update order. With a list of names only those are
 * created (unknown names are ignored); opt-in debug layers come last.
 */
export async function createLayers(only?: readonly string[]): Promise<Layer[]> {
  const wanted = only ? new Set(only) : null;
  const layers = LAYER_NAMES.filter((name) => !wanted || wanted.has(name)).map((name) =>
    FACTORIES[name](),
  );
  for (const [name, load] of Object.entries(EXTRA_FACTORIES)) {
    if (wanted?.has(name)) layers.push(await load());
  }
  return layers;
}
