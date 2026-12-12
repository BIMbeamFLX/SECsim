/** Zé at the brick grill in Câmara and the open drum in the courtyard. The game owns
 * his rig and collider. This layer only adjusts the animated pose while he is cooking. */
import { MathUtils, Quaternion, Vector3, type Object3D } from 'three';
import { reachTwoJoints } from '../vehicles/rider';
import { chefProps } from './chefProps';

interface Point { x: number; z: number }
interface Station extends Point { y: number; drum: boolean }
const stations = new WeakMap<Object3D, Station>();
const chefs = new WeakMap<Object3D, ReturnType<typeof bindChef>>();
const reduced = typeof window !== 'undefined'
  && window.matchMedia?.('(prefers-reduced-motion: reduce)');

/** Bind to the real item, independent of the NPC's position correction to free ground. */
export function chefStation(scene: Object3D, station: Station | null): void {
  const actor = scene?.getObjectByName?.('npc-figure:ze');
  if (!actor) return;
  releaseChef(actor);
  if (station) stations.set(actor, station);
}

function bindChef(actor: Object3D, station: Station) {
  const back = actor.getObjectByName('Spine02');
  const chest = actor.getObjectByName('Spine');
  const head = actor.getObjectByName('Head');
  const arm = actor.getObjectByName('LeftArm');
  const elbow = actor.getObjectByName('LeftForeArm');
  const wrist = actor.getObjectByName('LeftHand');
  const free = actor.getObjectByName('RightArm');
  const freeElbow = actor.getObjectByName('RightForeArm');
  const freeWrist = actor.getObjectByName('RightHand');
  if (!back || !chest || !head || !arm || !elbow || !wrist || !free || !freeElbow || !freeWrist) {
    return null; // The approved illustration remains in place during loading or a pack outage.
  }
  const props = chefProps(actor, head, chest, back);
  const saved = [back, chest, head, arm, elbow, wrist, free, freeElbow].map((joint) => ({
    joint, rotation: new Quaternion(),
  }));
  const target = new Vector3();
  const grill = new Vector3();
  const axis = new Vector3();
  const q = new Quaternion();
  const parentRotation = new Quaternion();
  const inverse = new Quaternion();
  let time = 0;
  let greeting = Infinity;
  let looking = 0;
  let posed = false;
  function restore(): void {
    if (!posed) return;
    for (const { joint, rotation } of saved) joint.quaternion.copy(rotation);
    posed = false;
  }
  return {
    restore,
    greet() { greeting = 0; },
    tick(dt: number, at: Point) {
      if (!actor.parent) return;
      restore();
      for (const { joint, rotation } of saved) rotation.copy(joint.quaternion);
      posed = true;
      time += dt;
      greeting += dt;
      const near = Math.hypot(at.x - actor.parent.position.x, at.z - actor.parent.position.z);
      const quiet = reduced && reduced.matches;
      const t = quiet ? 0 : time;
      const cycle = t % 5.4;
      // Lift clear of the bars, turn half a revolution, inspect the browning, set down.
      const lift = MathUtils.smoothstep(cycle, 0.4, 1.5)
        * (1 - MathUtils.smoothstep(cycle, 2.7, 3.7));
      const turn = MathUtils.smoothstep(cycle, 1.15, 2.45);
      const greet = quiet || greeting >= 2.1 ? 0 : Math.sin(Math.PI * greeting / 2.1) ** 2;
      const nod = quiet || greeting >= 0.72 ? 0 : Math.sin(Math.PI * greeting / 0.72) ** 2;
      looking = MathUtils.damp(looking, near < 3.8 || greet > 0 ? 1 : 0, 5, dt);
      back.rotateX(0.21 - 0.11 * lift - 0.06 * greet);
      chest.rotateZ(-0.06 + 0.03 * Math.sin(2 * t) + 0.075 * greet);
      head.rotateX(0.28 * (1 - looking) - 0.19 * looking + 0.14 * nod - 0.07 * lift);
      const handle = target.set(station.drum ? 0.26 : 0.2, 1.02 + 0.19 * lift + 0.06 * greet,
        0.43 - 0.09 * lift);
      actor.localToWorld(handle);
      reachTwoJoints(arm, elbow, wrist, handle);

      // Hold the laurel stick along the palm. Roll the wrist only through its natural
      // range. The fingers turn the rest of the stick and regrip during the pause.
      wrist.getWorldQuaternion(q);
      axis.set(0, 1, 0).applyQuaternion(q);
      target.set(0, -0.15 + lift * 0.27, 1)
        .applyQuaternion(actor.getWorldQuaternion(q)).normalize();
      q.setFromUnitVectors(axis, target);
      elbow.getWorldQuaternion(parentRotation);
      q.premultiply(inverse.copy(parentRotation).invert()).multiply(parentRotation);
      wrist.quaternion.premultiply(q);
      wrist.rotateY(0.86 * (turn - 0.5) * lift);
      wrist.localToWorld(target.set(0, 0.084, 0.018));
      props.skewer.position.copy(actor.worldToLocal(target));
      const ahead = station.drum ? 0 : 0.2;
      grill.set(station.x + ahead, station.y + 0.19 * lift + 0.09 * greet, station.z);
      actor.worldToLocal(grill);
      axis.copy(grill).sub(props.skewer.position);
      props.skewer.quaternion.setFromUnitVectors(FORWARD, axis.normalize());
      props.skewer.rotateZ(Math.PI * (Math.floor(t / 5.4) + turn));
      // The other hand opens toward the guest and settles beside the apron.
      actor.localToWorld(target.set(-0.30 - 0.09 * greet, 1.03 + 0.29 * greet,
        0.22 + 0.16 * greet + 0.07 * lift));
      reachTwoJoints(free, freeElbow, freeWrist, target);
    },
    dispose() {
      restore();
      props.dispose();
    },
  };
}
const FORWARD = new Vector3(0, 0, 1);

export function poseChef(actor: Object3D, dt: number, at: Point): void {
  const station = stations.get(actor);
  if (!station) return;
  let chef = chefs.get(actor);
  if (!chef) {
    chef = bindChef(actor, station);
    if (chef) chefs.set(actor, chef);
  }
  chef?.tick(dt, at);
}

export function restoreChef(actor: Object3D): void { chefs.get(actor)?.restore(); }
export function greetChef(actor: Object3D): void { chefs.get(actor)?.greet(); }
export function releaseChef(actor: Object3D): void {
  chefs.get(actor)?.dispose();
  chefs.delete(actor);
  stations.delete(actor);
}
