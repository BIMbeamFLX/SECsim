/**
 * The cargo box (docs/W1-DEMO-SPEC.md 3.3): the coffee bag rides in an open top box on the rear
 * rack of the scooter the player stood by, or on the bed of the trailer that scooter tows. No
 * timer, no delivery leg. It stays through Friday: each morning on the scooter at the flat door
 * (market.ts), after a reload on the first scooter that comes near.
 *
 * Where cargo rides comes from the vehicles (Vehicles.cargoAnchor), which the game hands to
 * week 1 as Week1Context.cargoAnchor: only they know which scooter tows the trailer, so the
 * trailer's bed comes only through them. Without that port (tests, a world without vehicles) the
 * box finds the nearest scooter in the scene itself and makes its rack the same way.
 */
import { Group, type Object3D, type Scene } from 'three';
import { SCOOTER_NODES } from '../../vehicles/model';
import { buildCoffeeBag, buildTopBox, type HeistProp } from './props';

/** Where cargo rides near (x, z): a scooter's rear rack or the trailer's bed; null if none. */
export type CargoAnchor = (x: number, z: number, maxM: number) => Object3D | null;

/** Name of a rack on a scooter's root (vehicles/index.ts rackOf). */
const RACK = 'cargo-rack';
/** Height of the rack over the scooter's origin, and its place behind it, without the nodes. */
const RACK_FALLBACK = { y: 0.8, z: -0.6 } as const;

/** The box and the bag as the heist drives them. */
export interface Cargo {
  /** True while the bag rides somewhere. */
  readonly loaded: boolean;
  /** True if a scooter or a trailer to carry it stands within maxM of (x, z). */
  near(x: number, z: number, maxM: number): boolean;
  /**
   * Put the bag (and the box, on a scooter) on the anchor near (x, z); false if none. Already
   * there, it stays as it is.
   */
  load(x: number, z: number, maxM: number): boolean;
  /** Take the bag and the box off again. */
  unload(): void;
  dispose(): void;
}

/**
 * The rear rack of the scooter in the scene nearest to (x, z) within maxM: the vehicles' own
 * rack if it was made, else one made as they make it (seat height, over the rear axle).
 */
export function sceneRack(scene: Scene, x: number, z: number, maxM: number): Object3D | null {
  let best: Object3D | null = null;
  let bestM = maxM;
  for (const child of scene.children) {
    if (child.name !== 'scooter') continue;
    const distance = Math.hypot(child.position.x - x, child.position.z - z);
    if (distance <= bestM) {
      best = child;
      bestM = distance;
    }
  }
  if (!best) return null;
  const kept = best.getObjectByName(RACK);
  if (kept) return kept;
  const rear = best.getObjectByName(SCOOTER_NODES.rearWheel);
  const seat = best.getObjectByName(SCOOTER_NODES.seat);
  const rack = new Group();
  rack.name = RACK;
  rack.position.set(0, seat?.position.y ?? RACK_FALLBACK.y, rear?.position.z ?? RACK_FALLBACK.z);
  best.add(rack);
  return rack;
}

/** The cargo of the heist; anchor defaults to the scene's scooters. */
export function createCargo(scene: Scene, anchor?: CargoAnchor): Cargo {
  const find: CargoAnchor = anchor ?? ((x, z, maxM) => sceneRack(scene, x, z, maxM));
  let box: HeistProp | null = null;
  let bag: HeistProp | null = null;

  function unload(): void {
    box?.dispose();
    bag?.dispose();
    box = null;
    bag = null;
  }

  return {
    get loaded(): boolean {
      return bag !== null;
    },
    near: (x, z, maxM) => find(x, z, maxM) !== null,
    load(x: number, z: number, maxM: number): boolean {
      const at = find(x, z, maxM);
      if (!at) return false;
      if (bag?.object.parent === at) return true;
      unload();
      bag = buildCoffeeBag();
      // A trailer has its own box: the bag stands on its bed. A scooter gets the top box.
      if (at.name === RACK) {
        box = buildTopBox();
        at.add(box.object);
        bag.object.position.set(0.04, 0.02, -0.02);
      }
      bag.object.rotation.y = 0.35;
      at.add(bag.object);
      return true;
    },
    unload,
    dispose: unload,
  };
}
