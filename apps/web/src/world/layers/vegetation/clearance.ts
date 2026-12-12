import { channelFootprint } from '../../channel-cut';
import { createRoadIndex } from '../../../vehicles/roadIndex';
import { COWORK_RIDE_WAYS } from '../../cowork-arrival';
import flatRideRoads from '../../flat-ride-roads.json';
import { pointInRing } from '../../footprints';
import type { WorldData } from '../../format';
import { heightAt, isInside, isSea, slopeAt, type HeightGrid } from '../../heightfield';
import { distanceToRing } from '../../mesh/piers';
import { CutIndex, makeCutShape } from '../roads/cut';
import { Occ, Zone, type Occupancy } from './occupancy';
import type { PlantSet } from './placement';
import type { PlantModel } from './plants';

// Santa Clara, Rua do Surdo and the public approach down to the marina.
const harbourWays = [
  'w27354418', 'w27354419', 'w1466019476', 'w116851859', 'w204126614', 'w54753783',
  'w166623141', 'w560521887', 'w117194813', 'w1475098526', 'w385504492', 'w385504493',
];
const rideRoadIds = new Set<string>([...flatRideRoads, ...COWORK_RIDE_WAYS, ...harbourWays]);
// Largo do Socorro, Rua de Santa Maria and the Lido gate to Jardim do Lido.
const promenadeWays = new Set([
  'w26737163', 'w166658379', 'w470416964',
  'w166552734', 'w410367785', 'w1423688024', 'w1470238736',
]);
const trees = new Set(['palm', 'banana', 'laurel', 'jacaranda', 'eucalyptus', 'pine', 'dragon', 'cypress']);

/** Re-site trees after asset substitution, using the crown envelope across all mesh LODs. */
export function clearTreeCrowns(plants: PlantSet, models: PlantModel[], data: Pick<WorldData, 'buildings' | 'locations' | 'roads'>,
  grid: HeightGrid, occupancy: Occupancy): void {
  const rideRoads = createRoadIndex(data.roads.filter(road => rideRoadIds.has(String(road.id))));
  const promenade = createRoadIndex(data.roads.filter(road => promenadeWays.has(String(road.id)) ||
    (road.name === 'Promenade do Funchal' && road.points.every(([x]) => x >= 510 && x <= 1465))));
  const shapes = data.buildings.map((b, i) => makeCutShape(Float64Array.from(b.ring.flat()), i));
  const buildings = new CutIndex(shapes);
  const channels = channelFootprint(grid.channelCuts);
  const probe = makeCutShape(new Float64Array(), -1);
  const radii = models.map(m => {
    if (!trees.has(m.species)) return null;
    const byHeight: number[] = [];
    let radius = 0;
    for (const lod of m.lods) {
      const pos = lod.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const radial = Math.hypot(pos.getX(i), pos.getZ(i));
        const band = Math.max(0, Math.floor(pos.getY(i)));
        byHeight[band] = Math.max(byHeight[band] ?? 0, radial);
        radius = Math.max(radius, radial);
      }
    }
    for (let band = 0; band < byHeight.length; band++) {
      byHeight[band] = Math.max(byHeight[band] ?? 0, byHeight[band - 1] ?? 0);
    }
    return { radius, byHeight };
  });

  function overlaps(x: number, z: number, radius: number): boolean {
    probe.minX = x - radius; probe.maxX = x + radius;
    probe.minZ = z - radius; probe.maxZ = z + radius;
    return buildings.above(probe).some(s => {
      const b = data.buildings[s.rank];
      if (distanceToRing(b.ring, x, z) <= radius) return true;
      if (!pointInRing(b.ring, x, z)) return false;
      return !b.holes?.some(h => pointInRing(h, x, z) && distanceToRing(h, x, z) > radius);
    });
  }

  const cell = (x: number, z: number) => Math.floor(x / 3) * 65536 + Math.floor(z / 3);
  const stems = new Set<number>();
  for (let i = 0; i < plants.count; i++) {
    if (radii[plants.model[i]]) stems.add(cell(plants.x[i], plants.z[i]));
  }
  for (let i = 0; i < plants.count; i++) {
    const reach = radii[plants.model[i]];
    if (!reach) continue;
    const x = plants.x[i], z = plants.z[i];
    const radius = reach.radius * plants.scale[i] + 0.65; // Wind motion and facade relief.
    // Keep trunks and low branches out of the lane. High palm fronds can shade the ride.
    const band = Math.min(reach.byHeight.length - 1, Math.floor(4.5 / plants.scaleY[i]));
    const laneMargin = Math.max(0.4, (reach.byHeight[band] ?? 0) * plants.scale[i]) + 0.5;
    const headBand = Math.min(reach.byHeight.length - 1, Math.floor(2.6 / plants.scaleY[i]));
    const headroom = (reach.byHeight[headBand] ?? 0) * plants.scale[i] + 0.45;
    if (!overlaps(x, z, radius) && !rideRoads.isRoad(x, z, laneMargin) && !promenade.isRoad(x, z, headroom)) continue;
    search: for (let d = 1.5; d <= 220; d += 1.5) {
      const steps = Math.ceil(Math.PI * d);
      for (let k = 0; k < steps; k++) {
        const angle = plants.rot[i] + k * 2 * Math.PI / steps;
        const px = x + d * Math.cos(angle), pz = z + d * Math.sin(angle);
        if (stems.has(cell(px, pz)) || !isInside(grid, px, pz, 2) || isSea(grid, px, pz)) continue;
        const zone = occupancy.zoneAt(px, pz);
        if (zone === Zone.Bare || zone === Zone.Seating || occupancy.at(px, pz) & (Occ.Road | Occ.Path | Occ.Building)) continue;
        if (promenade.isRoad(px, pz, headroom) || rideRoads.isRoad(px, pz, laneMargin) || slopeAt(grid, px, pz) > 1.05 || overlaps(px, pz, radius)) continue;
        if (channels?.contains(px, pz) || data.locations.some(l => Math.hypot(px-l.x, pz-l.z) < 14)) continue;
        plants.x[i] = px;
        plants.z[i] = pz;
        plants.y[i] += heightAt(grid, px, pz) - heightAt(grid, x, z);
        stems.add(cell(px, pz));
        break search;
      }
    }
  }
}
