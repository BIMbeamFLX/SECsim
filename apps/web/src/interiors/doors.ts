import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import type { Art2dKey } from '../art2d';
import { centredArea, drawArea, paintedTexture } from '../world/painted';
import { doorOffset, nearestWallSpot, type GroundPoint, type WallSpot } from '../objectives/logic';
import type { Building } from '../world/format';
import { type Interior, INTERIORS } from './rooms';

export interface InteriorEntrance {
  name: string;
  ids: readonly string[];
}
interface Door extends InteriorEntrance {
  at: GroundPoint;
  wall: WallSpot;
}
interface Address extends InteriorEntrance {
  footprint: string;
  front: readonly [number, number];
}

/** Fictional story uses of facades on the Funchal bake. IDs keep them out of unrelated worlds. */
const ADDRESSES: readonly Address[] = [
  { name: 'Cowork annex', footprint: 'landmark:cowork-house-east', front: [168, 758],
    ids: ['dawn-courtyard', 'tube-post', 'guest-rooms', 'cowork-cellar', 'cowork-server-room', 'signal-gallery', 'unplug', 'parcel-bench', 'firmware-workbench'] },
  { name: 'Harbour flat', footprint: 'w167023094', front: [628, 1051],
    ids: ['window-sensors', 'harbour-drop', 'harbour-engine-room', 'window-blackout', 'relay-window'] },
  { name: 'Harbour bar', footprint: 'w1108192620', front: [329, 1271],
    ids: ['harbour-card-table', 'harbour-billiards'] },
  { name: 'Avó’s house', footprint: 'w475532305', front: [1457, 1051],
    ids: ['avo-balcony', 'avo-kitchen'] },
  { name: 'Civil registry', footprint: 'w320885660', front: [552, 891], ids: ['registry'] },
  // The shop house whose facade carries the FIAT LUX branch front (cityStory.ts, 'fiat-lux').
  { name: 'FIAT LUX', footprint: 'w167023087', front: [574.6, 1104.35], ids: ['fiat-bank'] },
  { name: 'Lido courier hatch', footprint: 'w404317118', front: [-1665, 2356], ids: ['courier-hatch'] },
];
const HOME = {name: 'Old Town flat', ids: ['old-town-flat', 'friday-bedroom', 'bare-flat']};

/** Both the player and the camera must be able to approach a street entrance from the front. */
export function locateInteriorDoors(buildings: readonly Building[], flat: WallSpot | null,
  clear: (x: number, z: number) => boolean): Door[] {
  const doors: Door[] = [];
  function place(address: InteriorEntrance, wall: WallSpot | null) {
    if (!wall) return false;
    const at = doorOffset(wall, 1.55), street = doorOffset(wall, 2.65);
    if (!clear(at.x, at.z) || !clear(street.x, street.z)) return false;
    doors.push({...address, wall, at}); return true;
  }
  place(HOME, flat);
  for (const address of ADDRESSES) {
    const ring = buildings.find(b => b.id === address.footprint)?.ring;
    if (!ring) continue;
    const [x, z] = address.front;
    const options = [nearestWallSpot([ring], x, z, 50)];
    // The closest facade can share a wall with a neighbour. Try the other side of this house.
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      options.push(nearestWallSpot([ring], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2));
    }
    options.some(wall => place(address, wall));
  }
  return doors;
}

/**
 * The rooms behind the door at `position`: those of the weeks done and the current one; a room
 * with a story step (Interior.step) only once `reached(step)` says the story got there.
 */
export function availableEntrance(doors: readonly Door[], position: GroundPoint, completed: number,
  reached: (step: string) => boolean) {
  const door = doors.find(d => Math.hypot(d.at.x - position.x, d.at.z - position.z) < 1.65);
  if (!door) return null;
  const open = (room: Interior) =>
    room.week <= completed + 1 && (room.step === undefined || reached(room.step));
  const ids = door.ids.filter(id => INTERIORS.some(room => room.id === id && open(room)));
  return ids.length ? {name: door.name, ids} : null;
}

/** The glazed azulejo plaque (art2d.ts, ORDERS-b3.md A1): blue tile border, cream centre. */
export const DOOR_PLAQUE_ART: Art2dKey = 'world-door-plaque';

/** Size of a door plaque: metres, and its canvas (the 784 x 256 used area at half size). */
export const DOOR_PLAQUE = { widthM: 1.04, heightM: .34, width: 392, height: 128 } as const;

/** The plaque inside its 1024 x 256 picture. */
export const DOOR_PLAQUE_AREA = centredArea(DOOR_PLAQUE_ART, 784, 256);

/** Paint a door plaque: the glazed tile (or a plain cream plate) and the door name. */
export function paintDoorPlaque(g: CanvasRenderingContext2D, name: string,
  image: CanvasImageSource | null) {
  const {width: w, height: h} = DOOR_PLAQUE;
  if (image) drawArea(g, image, DOOR_PLAQUE_AREA, 0, 0, w, h);
  else {
    g.fillStyle = '#e7dfcd'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#355b70'; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16);
  }
  g.fillStyle = '#253e4c'; g.textAlign = 'center'; g.textBaseline = 'middle';
  // The cream centre inside the tile border is about two thirds of the plaque.
  g.font = `bold ${image ? 34 : 39}px Georgia, serif`;
  g.fillText(name, w / 2, h / 2 + 1, image ? w * .62 : w - 44);
}

/** Painted glazed plaques identify the doors on foot without adding map pins or blocking the walk. */
export function mountDoorPlaques(doors: readonly Door[], ground: (x: number, z: number) => number) {
  const root = new Group();
  const geometry = new PlaneGeometry(DOOR_PLAQUE.widthM, DOOR_PLAQUE.heightM);
  root.name = 'chapter-door-plaques';
  const surfaces: MeshBasicMaterial[] = [];
  for (const {wall, name, at} of doors) {
    const texture = paintedTexture(DOOR_PLAQUE_ART, DOOR_PLAQUE.width, DOOR_PLAQUE.height,
      (g, image) => paintDoorPlaque(g, name, image));
    if (!texture) continue;
    const mat = new MeshBasicMaterial({map: texture}); surfaces.push(mat);
    const home = name === HOME.name;
    const plaque = new Mesh(geometry, mat), p = doorOffset(wall, .18, home ? 0 : -.76);
    plaque.name = name;
    plaque.position.set(p.x, ground(home ? wall.x : at.x, home ? wall.z : at.z) + (home ? 2.7 : 1.77), p.z);
    plaque.rotation.y = wall.yaw; root.add(plaque);
  }
  return { root, dispose() {
    root.removeFromParent(); geometry.dispose();
    for (const mat of surfaces) { mat.map?.dispose(); mat.dispose(); }
  } };
}
