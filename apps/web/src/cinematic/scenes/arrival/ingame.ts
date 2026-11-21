/**
 * The trailer with Gigi for the game after the handover: hitched behind the ridden scooter,
 * Gigi seated and pointing towards the goal. The game calls update() once per frame.
 */
import { type Object3D, Vector3 } from 'three';
import { type CharacterAvatar, createCharacterAvatar } from '../../../player/avatar';
import { createTrailerFollower, type TowPose } from '../../../vehicles/trailer';
import { createTrailerModel, TRAILER_NODES, type TrailerModel } from '../../assets/trailer';
import { createArmGestures } from './gesture';

/** Options of createGameTrailer. */
export interface GameTrailerOptions {
  /** Parent of the trailer, usually the game scene. */
  parent: Object3D;
  heightAt(x: number, z: number): number;
  /** App base URL; Gigi is read from `${baseUrl}models/gigi.glb`. */
  baseUrl: string;
  /** Point Gigi's arm at this ground point while the scooter stands; null keeps it down. */
  pointAt?: { x: number; z: number } | null;
  onError?: (message: string) => void;
}

/** Trailer plus passenger in the game. */
export interface GameTrailer {
  readonly model: TrailerModel;
  readonly gigi: CharacterAvatar;
  /** Follow the tow pose; speed (m/s) lowers the pointing arm while riding. */
  update(dt: number, tow: TowPose, speed: number): void;
  setPointAt(point: { x: number; z: number } | null): void;
  /** False takes Gigi off the seat (he gets off); true seats him again. */
  setPassenger(seated: boolean): void;
  readonly seated: boolean;
  dispose(): void;
}

/** Height of Gigi's hip joint above the seat cushion, metres. */
const HIP_ABOVE_SEAT_M = 0.1;

/** Seat a figure in the ride pose on the trailer seat, facing forwards. */
export function seatPassenger(model: TrailerModel, figure: CharacterAvatar): void {
  const seat = model.node(TRAILER_NODES.seat);
  if (figure.object.parent !== seat) seat.add(figure.object);
  figure.setPose('ride', true);
  figure.object.position.set(0, HIP_ABOVE_SEAT_M - figure.info().rideHipHeightM, -0.06);
  figure.object.rotation.set(0, 0, 0);
}

/** Build the trailer with Gigi; place() happens on the first update. */
export function createGameTrailer(options: GameTrailerOptions): GameTrailer {
  const model = createTrailerModel();
  options.parent.add(model.object);
  const follower = createTrailerFollower(model.object, options.heightAt, { wheels: model.wheels });
  const gigi = createCharacterAvatar({
    name: 'gigi',
    url: `${options.baseUrl}models/gigi.glb`,
    onError: options.onError,
  });
  const arms = createArmGestures(gigi.object);
  const shoulder = new Vector3();
  const target = new Vector3();
  let pointAt = options.pointAt ?? null;
  let placed = false;
  let weight = 0;
  let seated = true;

  return {
    model,
    gigi,
    update(dt: number, tow: TowPose, speed: number): void {
      if (placed) follower.update(tow);
      else follower.place(tow);
      placed = true;
      if (!seated) return;
      arms.restore();
      seatPassenger(model, gigi);
      gigi.tick(dt, 0);
      const wanted = pointAt && Math.abs(speed) < 1.5 ? 1 : 0;
      weight += (wanted - weight) * (1 - Math.exp(-4 * Math.max(dt, 0)));
      if (pointAt && weight > 0.01 && arms.shoulder('right', shoulder)) {
        target.set(pointAt.x - shoulder.x, 0, pointAt.z - shoulder.z).normalize();
        target.multiplyScalar(0.7).add(shoulder);
        target.y += 0.2;
        arms.reach('right', target, weight);
      }
    },
    setPointAt(point): void {
      pointAt = point;
    },
    setPassenger(next: boolean): void {
      seated = next;
      gigi.object.visible = next;
      if (!next) arms.restore();
    },
    get seated(): boolean {
      return seated;
    },
    dispose(): void {
      arms.restore();
      gigi.dispose();
      model.dispose();
    },
  };
}
