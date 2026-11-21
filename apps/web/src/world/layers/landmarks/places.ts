/**
 * Where a place is marked and entered. data/locations.json keeps the OSM point of each place;
 * that point often lies inside the building it names or in a harbour basin. The marker (light
 * pillar, ground ring, name plate) and the arrival point move to open ground in front of it:
 * hand-picked spots where a place needs a view, the nearest free ground elsewhere.
 */
import type { Vec2, WorldLocation } from '../../format';

/** A hand-picked spot of a place, as offsets east (x) and south (z) of its OSM point, metres. */
export interface PlaceAnchor {
  /** Where the light pillar and the ground ring stand. */
  marker: Vec2;
  /** Where a teleport puts the player; defaults to spawnOffsetM south of the marker. */
  arrival?: Vec2;
  /** What the camera faces on arrival; defaults to the marker. */
  look?: Vec2;
  /** Why the spot was chosen. */
  note: string;
}

/**
 * Hand-picked spots. Offsets keep the OSM coordinate in data/locations.json the single source
 * of where a place is; a rebake that moves a place moves its spots with it.
 */
export const PLACE_ANCHORS: Readonly<Record<number, PlaceAnchor>> = {
  3: {
    marker: [0, 2.4],
    arrival: [0, 5],
    note:
      'Fictional flat. Its point is 2.2 m from the house wall, the marker ring would run up ' +
      'it; the arrival stays where the story has always put the player.',
  },
  4: {
    marker: [22.7, 48.1],
    arrival: [22.2, 43.1],
    look: [31.6, 73],
    note:
      'OSM point lies in the marina basin. Paved walkway on the mole, the pirate ship at its ' +
      'berth straight ahead past the marker, the marina and the town amphitheatre behind.',
  },
  5: {
    marker: [0.4, 10.4],
    arrival: [12, 8.5],
    note:
      'OSM point lies inside the bar. Paved street in front of the bar door, between the bar ' +
      'and its terrace, at the east end of Largo do Socorro. Arrival east of it: bar, terrace ' +
      'and the street down to the sea in one view.',
  },
  6: {
    marker: [-14.9, -19.9],
    arrival: [-22.4, -17.4],
    note:
      'OSM point lies inside the market hall. Street at its north-west corner, towards the ' +
      'river; the hall runs along the right of the view.',
  },
  7: {
    marker: [-34.8, 15.7],
    arrival: [-41.4, 18],
    note:
      'OSM point lies inside the cathedral. Square 9 m in front of the west front with the ' +
      'portal, arrival further out facing it.',
  },
  8: {
    marker: [-0.9, 26],
    arrival: [-0.9, 32],
    note:
      'OSM point lies inside the Monte church. In front of the south front with its two ' +
      'towers, at the top of the stairway; arrival below it facing the church.',
  },
  9: {
    marker: [0, -3.5],
    arrival: [0, -9],
    look: [6.6, 11],
    note:
      'OSM point lies on the edge of the big pool, the arrival south of it was in the water. ' +
      'Deck north of the pool, the ring clear of the water; arrival behind it facing the pools.',
  },
};

/** Clearance the marker keeps to every wall: the ring and the pillar stay outside, metres. */
export const MARKER_CLEARANCE_M = 3.5;
/** Farthest the automatic search moves a marker from its OSM point, metres. */
export const MARKER_SEARCH_M = 80;
/** Step of the automatic search, metres. */
const SEARCH_STEP_M = 1;

/** Ground tests for a marker. */
export interface MarkerGround {
  /** Walkable, with the marker ring off every wall: an OSM point here keeps its marker. */
  open(x: number, z: number): boolean;
  /** Walkable and MARKER_CLEARANCE_M clear of every wall: where a moved marker may go. */
  free(x: number, z: number): boolean;
}

/** Ground point in the local frame, metres. */
export interface PlacePoint {
  x: number;
  z: number;
}

/**
 * Where the marker of a place stands: its hand-picked spot, else its OSM point when that is
 * open ground, else the nearest free point on rings around it, else the OSM point.
 */
export function placeMarker(location: WorldLocation, ground: MarkerGround): PlacePoint {
  const anchor = PLACE_ANCHORS[location.nr] as PlaceAnchor | undefined;
  if (anchor) return { x: location.x + anchor.marker[0], z: location.z + anchor.marker[1] };
  if (ground.open(location.x, location.z)) return { x: location.x, z: location.z };
  for (let radius = SEARCH_STEP_M; radius <= MARKER_SEARCH_M; radius += SEARCH_STEP_M) {
    const samples = Math.max(8, Math.ceil((2 * Math.PI * radius) / SEARCH_STEP_M));
    for (let i = 0; i < samples; i += 1) {
      const angle = (i / samples) * Math.PI * 2;
      const x = location.x + Math.cos(angle) * radius;
      const z = location.z + Math.sin(angle) * radius;
      if (ground.free(x, z)) return { x, z };
    }
  }
  return { x: location.x, z: location.z };
}

/**
 * First guess of the arrival point: the hand-picked one; else offsetM past a moved marker,
 * away from the place, so the camera behind the player sees marker and place; else offsetM
 * south of the marker.
 */
export function arrivalSeed(
  location: WorldLocation,
  marker: PlacePoint,
  offsetM: number,
): PlacePoint {
  const anchor = PLACE_ANCHORS[location.nr] as PlaceAnchor | undefined;
  if (anchor?.arrival) {
    return { x: location.x + anchor.arrival[0], z: location.z + anchor.arrival[1] };
  }
  const dx = marker.x - location.x;
  const dz = marker.z - location.z;
  const moved = Math.hypot(dx, dz);
  if (moved < 0.5) return { x: marker.x, z: marker.z + offsetM };
  return { x: marker.x + (dx / moved) * offsetM, z: marker.z + (dz / moved) * offsetM };
}

/** What the camera faces after arriving at a place: the hand-picked view, else the marker. */
export function placeLook(location: WorldLocation, marker: PlacePoint): PlacePoint {
  const anchor = PLACE_ANCHORS[location.nr] as PlaceAnchor | undefined;
  if (anchor?.look) return { x: location.x + anchor.look[0], z: location.z + anchor.look[1] };
  return marker;
}
