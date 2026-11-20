import type { Layer } from '../context';
import { createBackdropLayer } from './backdrop';
import { createBuildingsLayer } from './buildings';
import { createMarkersLayer } from './markers';
import { createRoadsLayer } from './roads';
import { createSeaLayer } from './sea';
import { createSkyLayer } from './sky';
import { createTerrainLayer } from './terrain';
import { createVegetationLayer } from './vegetation';

/** All world layers in their fixed init and update order. */
export function createLayers(): Layer[] {
  return [
    createSkyLayer(),
    createTerrainLayer(),
    createSeaLayer(),
    createBackdropLayer(),
    createBuildingsLayer(),
    createRoadsLayer(),
    createVegetationLayer(),
    createMarkersLayer(),
  ];
}
