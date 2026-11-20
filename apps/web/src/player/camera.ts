/**
 * Third-person orbit camera.
 * Distance range and the idea of pulling in on obstructions follow the Ecctrl camera setup in
 * PalaceOfCulture, apps/web/src/scene/PalaceScene.tsx, commit c79d7ec (values only).
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { CONFIG } from '../config';
import type { PhysicsWorld } from '../physics/world';
import { heightAt, type HeightGrid } from '../world/heightfield';

/** Third-person camera rig orbiting the player. */
export interface CameraRig {
  /** Heading of the view, radians; 0 looks north (-z), positive turns left (west). */
  yaw: number;
  /** Elevation of the camera above the horizon through the target, radians. */
  pitch: number;
  /** Wanted distance to the target, metres. */
  distance: number;
  /** Apply look and zoom deltas from the input. */
  applyInput(lookX: number, lookY: number, zoom: number): void;
  /** Place the camera for the player's feet position. */
  update(dt: number, feet: { x: number; y: number; z: number }): void;
  /** Unit vector on the ground plane the camera looks along. */
  forward(): { x: number; z: number };
}

/** Create the camera rig; exclude is the player's own collider. */
export function createCameraRig(
  camera: PerspectiveCamera,
  physics: PhysicsWorld,
  grid: HeightGrid,
  exclude: RAPIER.Collider,
): CameraRig {
  const cfg = CONFIG.camera;
  const target = new Vector3();
  const offset = new Vector3();
  let currentDistance: number = cfg.distanceInitialM;

  const rig: CameraRig = {
    yaw: 0,
    pitch: cfg.pitchInitialRad,
    distance: cfg.distanceInitialM,
    applyInput(lookX: number, lookY: number, zoom: number): void {
      rig.yaw -= lookX * cfg.rotateRadPerPx;
      rig.pitch = MathUtils.clamp(
        rig.pitch + lookY * cfg.rotateRadPerPx,
        cfg.pitchMinRad,
        cfg.pitchMaxRad,
      );
      if (zoom !== 0) {
        rig.distance = MathUtils.clamp(
          rig.distance * cfg.zoomStep ** zoom,
          cfg.distanceMinM,
          cfg.distanceMaxM,
        );
      }
    },
    update(dt: number, feet: { x: number; y: number; z: number }): void {
      target.set(feet.x, feet.y + cfg.targetHeightM, feet.z);
      const cosPitch = Math.cos(rig.pitch);
      offset.set(
        Math.sin(rig.yaw) * cosPitch,
        Math.sin(rig.pitch),
        Math.cos(rig.yaw) * cosPitch,
      );

      let allowed = rig.distance;
      const hit = physics.castRay(target, offset, rig.distance + cfg.clearanceM, exclude);
      if (hit) allowed = Math.max(hit.distance - cfg.clearanceM, 0.4);
      if (allowed < currentDistance) currentDistance = allowed;
      else {
        currentDistance += (allowed - currentDistance) * (1 - Math.exp(-cfg.easeOutRate * dt));
      }

      camera.position.copy(target).addScaledVector(offset, currentDistance);
      const floor = Math.max(
        heightAt(grid, camera.position.x, camera.position.z),
        grid.seaLevel,
      );
      if (camera.position.y < floor + cfg.clearanceM) camera.position.y = floor + cfg.clearanceM;
      camera.lookAt(target);
    },
    forward(): { x: number; z: number } {
      return { x: -Math.sin(rig.yaw), z: -Math.cos(rig.yaw) };
    },
  };
  return rig;
}
