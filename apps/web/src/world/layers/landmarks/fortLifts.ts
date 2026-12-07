import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PhysicsWorld } from '../../../physics/world';
import type { PlayerController } from '../../../player/controller';

/** Stops coincide with the landings authored in funchal-forts.blend (world metres). */
const SITES = [
  { x: 1490.4, z: 1130, top: 15.2, cabinYaw: Math.PI / 2 },
  { x: -28, z: 1738.2, top: 13.7, cabinYaw: 0 },
] as const;

export function createFortLifts(physics: PhysicsWorld, player: PlayerController, ground: (x: number, z: number) => number) {
  const root = new Group();
  root.name = 'fort-lifts';
  const steel = new MeshStandardMaterial({ color: 0x464344, roughness: 0.78 });
  const brass = new MeshStandardMaterial({ color: 0xb48e52, roughness: 0.68 });
  function beams(boxes: BoxGeometry[], material: MeshStandardMaterial): Mesh {
    const geometry = mergeGeometries(boxes)!;
    for (const box of boxes) box.dispose();
    return new Mesh(geometry, material);
  }
  const cars = SITES.map(({ x, z, top, cabinYaw }) => {
    const base = physics.groundBelow(x, z, ground(x, z) + 1) + 0.08;
    const cabin = new Group();
    cabin.position.set(x, base, z);
    // The open ends face the terrace walkway at each fort.
    cabin.rotation.y = cabinYaw;
    root.add(cabin);
    const frame = [
      new BoxGeometry(2.2, 0.15, 2.2).translate(0, -0.075, 0),
      new BoxGeometry(2.32, 0.16, 2.32).translate(0, 2.55, 0),
    ];
    const uprights: BoxGeometry[] = [];
    for (const side of [-1, 1]) {
      frame.push(new BoxGeometry(.055, .22, 2).translate(side, .14, 0));
      frame.push(new BoxGeometry(.045, .045, 2).translate(side, .53, 0));
      for (const zOffset of [-.5, 0, .5]) {
        frame.push(new BoxGeometry(.035, .78, .035).translate(side, .63, zOffset));
      }
      uprights.push(new BoxGeometry(.07, .055, 2.06).translate(side, 1.03, 0));
    }
    cabin.add(beams(frame, steel));
    const guides: BoxGeometry[] = [];
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      uprights.push(new BoxGeometry(.075, 2.5, .075).translate(dx, 1.25, dz));
      guides.push(new BoxGeometry(.12, top-base+3, .12).translate(dx*1.23, 0, dz*1.23));
    }
    cabin.add(beams(uprights, brass));
    const shaft = beams(guides, steel);
    shaft.position.set(x, (base+top+3)/2, z);
    root.add(shaft);
    // The lower landing stays in place even while the cab serves the other floor.
    const lower = physics.addWalkable(physics.rapier.ColliderDesc.cuboid(1.14,.05,1.14)
      .setTranslation(x,base-.05,z));
    return { x, z, top, base, cabin, lower, destination: base, rider: false, requested: false };
  });
  const near = () => cars.find(car => Math.hypot(player.state.x-car.x, player.state.z-car.z)<1.42 &&
    Math.min(Math.abs(player.state.y-car.base), Math.abs(player.state.y-car.top))<.65);
  return {
    root,
    prompt() {
      const car = near();
      return car && !car.rider ? 'E · Lift ' + (Math.abs(player.state.y-car.top)<.65?'down':'up') : null;
    },
    update(dt: number, interact: boolean) {
      const stop = near();
      let carried = false;
      for (const car of cars) {
        if (car !== stop && !car.rider) car.requested = false;
        if (car === stop && !car.rider) {
          const floor = Math.abs(player.state.y-car.top)<.65 ? car.top : car.base;
          car.destination = floor;
          if (interact) car.requested = true;
          if (car.requested && Math.abs(car.cabin.position.y-floor)<.12) {
            car.requested = false;
            car.destination = floor === car.base ? car.top : car.base;
            car.rider = true;
          }
        }
        const delta = car.destination-car.cabin.position.y;
        car.cabin.position.y += Math.sign(delta)*Math.min(Math.abs(delta),dt*2.5);
        if (car.rider) {
          player.carryTo(car.x,car.cabin.position.y+.025,car.z);
          carried = true;
          if (car.cabin.position.y === car.destination) car.rider = false;
        }
      }
      return carried;
    },
    dispose() {
      for (const car of cars) car.lower();
      root.traverse(node => { if (node instanceof Mesh) node.geometry.dispose(); });
      steel.dispose(); brass.dispose(); root.removeFromParent();
    },
  };
}
