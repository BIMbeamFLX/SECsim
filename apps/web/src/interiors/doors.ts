import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { doorOffset, nearestWallSpot, type GroundPoint, type WallSpot } from '../objectives/logic';
import type { Building } from '../world/format';
import { INTERIORS } from './rooms';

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

export function availableEntrance(doors: readonly Door[], position: GroundPoint, completed: number) {
  const door = doors.find(d => Math.hypot(d.at.x - position.x, d.at.z - position.z) < 1.65);
  if (!door) return null;
  const ids = door.ids.filter(id => INTERIORS.some(r => r.id === id && r.week <= completed + 1));
  return ids.length ? {name: door.name, ids} : null;
}

/** Painted glazed plaques identify the doors on foot without adding map pins or blocking the walk. */
export function mountDoorPlaques(doors: readonly Door[], ground: (x: number, z: number) => number) {
  const root = new Group(), geometry = new PlaneGeometry(1.04, .34);
  root.name = 'chapter-door-plaques';
  const surfaces: MeshBasicMaterial[] = [];
  for (const {wall, name, at} of doors) {
    const canvas = document.createElement('canvas'); canvas.width = 384; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#e7dfcd'; ctx.fillRect(0, 0, 384, 128);
    ctx.strokeStyle = '#355b70'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, 368, 112);
    ctx.fillStyle = '#253e4c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 39px Georgia, serif'; ctx.fillText(name, 192, 65, 340);
    const texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace;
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
