/**
 * Third-person orbit camera.
 * Distance range and the idea of pulling in on obstructions follow the Ecctrl camera setup in
 * PalaceOfCulture, apps/web/src/scene/PalaceScene.tsx, commit c79d7ec (values only).
 * Colliders pull the camera in; foliage, hulls and props without colliders are clipped away by
 * moving the near plane forward (see occlusion.ts).
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import { MathUtils, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import { CONFIG } from '../config';
import type { PhysicsWorld } from '../physics/world';
import { heightAt, type HeightGrid } from '../world/heightfield';
import { createSoftOccluderProbe, nearPlaneFor, type SoftOccluderProbe } from './occlusion';

/** Free camera pose for screenshots: position and look-at point in the local frame, metres. */
export interface PhotoPose {
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  /** Vertical field of view, degrees; default CONFIG.camera.fovDeg. */
  fov?: number;
}

/** Orbit parameters for setView; omitted fields keep their value. */
export interface OrbitView {
  /** Heading, radians; 0 looks north (-z), positive turns left (west). */
  yaw?: number;
  /** Elevation of the camera above the target, radians. */
  pitch?: number;
  /** Distance to the target, metres. */
  distance?: number;
}

/** Whether all coordinates of a photo pose are finite and position and target differ. */
export function isValidPhotoPose(pose: PhotoPose): boolean {
  const values = [pose.x, pose.y, pose.z, pose.lookX, pose.lookY, pose.lookZ];
  if (!values.every((value) => Number.isFinite(value))) return false;
  if (pose.fov !== undefined && !Number.isFinite(pose.fov)) return false;
  return Math.hypot(pose.lookX - pose.x, pose.lookY - pose.y, pose.lookZ - pose.z) > 1e-6;
}

/** Adjustments on top of the orbit, e.g. while riding a vehicle; all zero by default. */
export interface CameraBias {
  /** Added to the orbit distance, metres. */
  distanceM: number;
  /** Added to the height of the look-at point, metres. */
  targetHeightM: number;
  /** Added to the camera elevation, radians. */
  pitchRad: number;
  /** Added to the field of view, degrees. */
  fovDeg: number;
}

/** Third-person camera rig orbiting the player. */
export interface CameraRig {
  /** Heading of the view, radians; 0 looks north (-z), positive turns left (west). */
  yaw: number;
  /** Elevation of the camera above the horizon through the target, radians. */
  pitch: number;
  /** Wanted distance to the target, metres. */
  distance: number;
  /** Adjustments applied on top of pitch, distance, target height and field of view. */
  bias: CameraBias;
  /** Apply look and zoom deltas from the input. */
  applyInput(lookX: number, lookY: number, zoom: number): void;
  /** Place the camera for the player's feet position. */
  update(dt: number, feet: { x: number; y: number; z: number }): void;
  /** Unit vector on the ground plane the camera looks along. */
  forward(): { x: number; z: number };
  /** Set the orbit directly (debug); the distance may exceed the zoom range. */
  setView(view: OrbitView): void;
  /** Detach the camera to a fixed pose, or pass null to follow the player again. */
  setPhoto(pose: PhotoPose | null): void;
  /** The active photo pose, or null while following the player. */
  getPhoto(): PhotoPose | null;
}

/** Top-level children of scene named in CONFIG.camera.softOccluderRoots. */
export function softOccluderRoots(scene: Object3D): Object3D[] {
  const names: readonly string[] = CONFIG.camera.softOccluderRoots;
  return scene.children.filter((child) => names.includes(child.name));
}

/**
 * Create the camera rig; exclude is the player's own collider. With a scene, the layers named
 * in CONFIG.camera.softOccluderRoots are clipped away when they come between camera and player.
 */
export function createCameraRig(
  camera: PerspectiveCamera,
  physics: PhysicsWorld,
  grid: HeightGrid,
  exclude: RAPIER.Collider,
  scene?: Object3D,
): CameraRig {
  const cfg = CONFIG.camera;
  const target = new Vector3();
  const offset = new Vector3();
  let currentDistance: number = cfg.distanceInitialM;
  let photo: PhotoPose | null = null;
  const probe: SoftOccluderProbe | null = scene
    ? createSoftOccluderProbe(() => softOccluderRoots(scene), {
        radiusM: cfg.softProbeRadiusM,
        maxTriangles: cfg.softMaxTriangles,
        maxSizeM: cfg.softMaxSizeM,
      })
    : null;
  const clip = { nearM: cfg.nearM, keepM: cfg.softKeepM, marginM: cfg.softMarginM };
  let softHit: number | null = null;
  let sinceProbe = Number.POSITIVE_INFINITY;
  let near: number = cfg.nearM;

  function setFov(degrees: number): void {
    const fov = MathUtils.clamp(degrees, CONFIG.photo.fovMinDeg, CONFIG.photo.fovMaxDeg);
    if (camera.fov === fov) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  function setNear(value: number): void {
    if (camera.near === value) return;
    camera.near = value;
    camera.updateProjectionMatrix();
  }

  /** Move the near plane in front of soft occluders; it jumps forward and eases back. */
  function clipSoftOccluders(dt: number): void {
    if (!probe) return;
    sinceProbe += dt;
    if (sinceProbe >= cfg.softProbeIntervalS) {
      sinceProbe = 0;
      softHit = probe.nearestHit(target, camera.position);
    }
    const distance = camera.position.distanceTo(target);
    const wanted = nearPlaneFor(distance, softHit, clip);
    if (wanted >= near) near = wanted;
    else near += (wanted - near) * (1 - Math.exp(-cfg.easeOutRate * dt));
    near = Math.min(near, nearPlaneFor(distance, 0, clip));
    if (near - cfg.nearM < 0.01) near = cfg.nearM;
    setNear(near);
  }

  const rig: CameraRig = {
    yaw: 0,
    pitch: cfg.pitchInitialRad,
    distance: cfg.distanceInitialM,
    bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0, fovDeg: 0 },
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
      if (photo) {
        near = cfg.nearM;
        if (probe) setNear(near);
        setFov(photo.fov ?? cfg.fovDeg);
        camera.position.set(photo.x, photo.y, photo.z);
        camera.lookAt(photo.lookX, photo.lookY, photo.lookZ);
        return;
      }
      setFov(cfg.fovDeg + rig.bias.fovDeg);
      target.set(feet.x, feet.y + cfg.targetHeightM + rig.bias.targetHeightM, feet.z);
      const pitch = MathUtils.clamp(
        rig.pitch + rig.bias.pitchRad,
        cfg.pitchMinRad,
        cfg.pitchMaxRad,
      );
      const wanted = rig.distance + rig.bias.distanceM;
      const cosPitch = Math.cos(pitch);
      offset.set(Math.sin(rig.yaw) * cosPitch, Math.sin(pitch), Math.cos(rig.yaw) * cosPitch);

      let allowed = wanted;
      const hit = physics.castRay(target, offset, wanted + cfg.clearanceM, exclude);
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
      clipSoftOccluders(dt);
    },
    forward(): { x: number; z: number } {
      return { x: -Math.sin(rig.yaw), z: -Math.cos(rig.yaw) };
    },
    setView(view: OrbitView): void {
      if (view.yaw !== undefined && Number.isFinite(view.yaw)) rig.yaw = view.yaw;
      if (view.pitch !== undefined && Number.isFinite(view.pitch)) {
        rig.pitch = MathUtils.clamp(view.pitch, cfg.pitchMinRad, cfg.pitchMaxRad);
      }
      if (view.distance !== undefined && Number.isFinite(view.distance)) {
        rig.distance = MathUtils.clamp(
          view.distance,
          cfg.distanceMinM,
          CONFIG.photo.viewDistanceMaxM,
        );
        currentDistance = rig.distance;
      }
    },
    setPhoto(pose: PhotoPose | null): void {
      photo = pose && isValidPhotoPose(pose) ? { ...pose } : null;
      if (!photo) setFov(cfg.fovDeg);
    },
    getPhoto(): PhotoPose | null {
      return photo ? { ...photo } : null;
    },
  };
  return rig;
}
