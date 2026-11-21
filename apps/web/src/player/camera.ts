/**
 * Third-person orbit camera.
 * Distance range and the idea of pulling in on obstructions follow the Ecctrl camera setup in
 * PalaceOfCulture, apps/web/src/scene/PalaceScene.tsx, commit c79d7ec (values only).
 * Colliders pull the camera in; foliage, hulls and props without colliders are clipped away by
 * moving the near plane forward (see occlusion.ts). Roofs above the wall colliders pull it in
 * too. The story can borrow the view for a guided shot (setGuide); any look, zoom or move input
 * gives it back at once.
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import { MathUtils, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import { CONFIG } from '../config';
import type { PhysicsWorld } from '../physics/world';
import type { Building } from '../world/format';
import { heightAt, type HeightGrid } from '../world/heightfield';
import { prepareFootprint } from '../world/mesh/buildings';
import {
  createRoofProbe,
  createSoftOccluderProbe,
  nearPlaneFor,
  type RoofProbe,
  type RoofVolume,
  roofVolume,
  type SoftOccluderProbe,
} from './occlusion';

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

/** A pose the story asks the camera to take: the eye and the point it looks at. */
export interface GuidePose {
  eye: { x: number; y: number; z: number };
  look: { x: number; y: number; z: number };
}

/** Timing of guided shots. */
export const GUIDE = {
  /** Seconds to blend from the orbit into a shot and back. */
  blendS: 0.9,
  /** Rate at which the eye pans from one shot to the next, 1/s. */
  panRate: 2.4,
  /** The player owns the view again after moving this far, metres. */
  breakM: 1.2,
  /** Shortest eye distance a wall may push a shot to, metres. */
  minEyeM: 1.1,
  /** A shot whose eye lies farther than this from the shown one cuts instead of panning. */
  cutM: 2.5,
  /** Radius around the framed figure the wall test skips (its own collider), metres. */
  figureM: 0.6,
  /**
   * Turns of the eye about its subject tried, smallest first, when foliage the near plane
   * cannot cut stands in a shot or a wall would pull it in, radians.
   */
  turnsRad: [0.35, -0.35, 0.7, -0.7, 1.05, -1.05],
  /** A turned eye must keep this share of the shot distance clear of walls. */
  turnClearShare: 0.8,
  /** The turn is chosen again once the subject moved this far, metres. */
  rechooseM: 1.5,
} as const;

/**
 * Near plane while a wall or roof pushes the camera in, metres: awnings, balconies and sills
 * on the facade have no collider and would otherwise fill the view from a few centimetres.
 */
export const PRESSED_NEAR_M = 1.0;

/** Ground-floor awnings (buildings/extras.ts): heights above the ground and reach, metres. */
export const FACADE_BAND = { lowM: 1.8, highM: 3.7, reachM: 1.2 } as const;

/** Blend weight of a guided shot: eased 0..1 from its linear progress. */
export function guideWeight(progress: number): number {
  const t = Math.min(Math.max(progress, 0), 1);
  return t * t * (3 - 2 * t);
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
  /**
   * Take a guided shot (eased in, panned between poses), or null to give the view back. Look,
   * zoom or moving the player ends it until the next null.
   */
  setGuide(pose: GuidePose | null): void;
  /** True while a guided shot shows, including its blend in and out. */
  guided(): boolean;
}

/** Top-level children of scene named in CONFIG.camera.softOccluderRoots. */
export function softOccluderRoots(scene: Object3D): Object3D[] {
  const names: readonly string[] = CONFIG.camera.softOccluderRoots;
  return scene.children.filter((child) => names.includes(child.name));
}

/** Roof volumes of the buildings, placed on the terrain as the colliders are. */
export function buildingRoofVolumes(
  buildings: readonly Building[],
  grid: HeightGrid,
): RoofVolume[] {
  const volumes: RoofVolume[] = [];
  const groundAt = (x: number, z: number): number => heightAt(grid, x, z);
  for (const building of buildings) {
    const footprint = prepareFootprint(building, groundAt, CONFIG.physics.foundationM);
    if (!footprint) continue;
    const volume = roofVolume({
      ring: footprint.outer,
      holes: footprint.holes,
      wallTopY: footprint.roofY,
      heightM: building.height_m,
      levels: building.levels,
      roofShape: building.roof_shape,
    });
    if (volume) volumes.push(volume);
  }
  return volumes;
}

/**
 * Create the camera rig; exclude is the player's own collider. With a scene, the layers named
 * in CONFIG.camera.softOccluderRoots are clipped away when they come between camera and player.
 * With buildings, their roofs pull the camera in as the wall colliders do.
 */
export function createCameraRig(
  camera: PerspectiveCamera,
  physics: PhysicsWorld,
  grid: HeightGrid,
  exclude: RAPIER.Collider,
  scene?: Object3D,
  buildings?: readonly Building[],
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
  const roofs: RoofProbe | null = buildings
    ? createRoofProbe(buildingRoofVolumes(buildings, grid))
    : null;
  /** Wanted guide pose; the shown one eases towards it. */
  let guideWanted: GuidePose | null = null;
  const guideEye = new Vector3();
  const guideLook = new Vector3();
  const anchor = new Vector3();
  const aim = new Vector3();
  const spot = new Vector3();
  const eyeAt = new Vector3();
  /** Linear blend progress 0..1 of the guided shot; input sets broken until the next null. */
  let guideProgress = 0;
  let guideBroken = false;
  /** True while a wall or roof holds the orbit camera closer than wanted. */
  let pressed = false;
  /** Turn of the shot eye about its subject that keeps foliage out (GUIDE.turnsRad). */
  let guideTurn = 0;
  /** Subject the turn was chosen for; NaN until the first shot. */
  const turnFor = new Vector3(Number.NaN, 0, 0);
  const subject = new Vector3();
  const turned = new Vector3();
  const ray = new Vector3();

  /** Free distance from origin along a unit direction, up to length: walls and roofs. */
  function freeDistance(origin: Vector3, direction: Vector3, length: number): number {
    let free = length;
    const reach = length + cfg.clearanceM;
    const hit = physics.castRay(origin, direction, reach, exclude);
    if (hit) free = Math.min(free, hit.distance - cfg.clearanceM);
    const roof = roofs ? roofs.firstHit(origin, direction, reach) : null;
    if (roof !== null) free = Math.min(free, roof - cfg.clearanceM);
    return free;
  }

  /**
   * A camera pushed against a wall slides further in while it would hang right in front of
   * the facade at awning height: awnings have no collider and would fill the view.
   */
  function clearOfFacade(distance: number): number {
    if (!roofs) return distance;
    let d = distance;
    for (; d > 0.4; d -= 0.2) {
      spot.copy(target).addScaledVector(offset, d);
      const above = spot.y - heightAt(grid, spot.x, spot.z);
      if (above < FACADE_BAND.lowM || above > FACADE_BAND.highM) break;
      if (roofs.facadeGap(spot.x, spot.z) >= FACADE_BAND.reachM) break;
    }
    return Math.max(d, 0.4);
  }

  /** Eye of a shot turned by angle about the vertical through its subject, into out. */
  function turnEye(pose: GuidePose, angle: number, out: Vector3): Vector3 {
    const dx = pose.eye.x - pose.look.x;
    const dz = pose.eye.z - pose.look.z;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return out.set(pose.look.x + dx * c + dz * s, pose.eye.y, pose.look.z - dx * s + dz * c);
  }

  /** True if the shot from eye keeps its subject clear of walls and of foliage it cannot cut. */
  function shotClear(eye: Vector3): boolean {
    ray.copy(eye).sub(subject);
    const length = ray.length();
    if (length < 1e-3) return true;
    ray.divideScalar(length);
    const skip = Math.min(GUIDE.figureM, length);
    turned.copy(subject).addScaledVector(ray, skip);
    if (skip + freeDistance(turned, ray, length - skip) < length * GUIDE.turnClearShare) {
      return false;
    }
    // The near plane cuts foliage only up to keepM in front of the subject.
    const hit = probe ? probe.nearestHit(subject, eye) : null;
    return hit === null || hit >= clip.keepM + clip.marginM;
  }

  /** For a new subject, the smallest turn whose view of it is clear (0 if none is). */
  function chooseTurn(pose: GuidePose): void {
    subject.set(pose.look.x, pose.look.y, pose.look.z);
    if (subject.distanceTo(turnFor) < GUIDE.rechooseM) return;
    turnFor.copy(subject);
    guideTurn = 0;
    if (!probe) return;
    const eye = new Vector3();
    for (const angle of [0, ...GUIDE.turnsRad]) {
      if (!shotClear(turnEye(pose, angle, eye))) continue;
      guideTurn = angle;
      return;
    }
  }

  /** Ease the shown guide pose towards the wanted one, kept clear of walls and roofs. */
  function followGuide(dt: number, fresh: boolean): void {
    if (!guideWanted) return;
    chooseTurn(guideWanted);
    const look = guideWanted.look;
    const eye = guideTurn === 0 ? guideWanted.eye : turnEye(guideWanted, guideTurn, turned);
    aim.set(eye.x - look.x, eye.y - look.y, eye.z - look.z);
    const length = aim.length();
    if (length < 1e-3) return;
    aim.divideScalar(length);
    // The test starts outside the framed figure: its own collider does not count.
    const skip = Math.min(GUIDE.figureM, length);
    spot.set(look.x, look.y, look.z).addScaledVector(aim, skip);
    const clear = skip + freeDistance(spot, aim, length - skip);
    const free = Math.min(Math.max(clear, GUIDE.minEyeM), length);
    eyeAt.set(look.x, look.y, look.z).addScaledVector(aim, free);
    spot.set(look.x, look.y, look.z);
    // A new speaker far away is a cut, as in film; a small move is a pan.
    const cut = fresh || eyeAt.distanceTo(guideEye) > GUIDE.cutM;
    const k = cut ? 1 : 1 - Math.exp(-GUIDE.panRate * dt);
    guideLook.lerp(spot, k);
    guideEye.lerp(eyeAt, k);
  }

  /** Mix the guided shot into the orbit pose; the look-at point ends up in target. */
  function blendGuide(dt: number, feet: { x: number; y: number; z: number }): void {
    const fresh = guideProgress === 0;
    if (guideWanted && !guideBroken) {
      if (fresh) anchor.set(feet.x, feet.y, feet.z);
      else if (Math.hypot(feet.x - anchor.x, feet.z - anchor.z) > GUIDE.breakM) {
        guideBroken = true;
      }
    }
    const step = (guideWanted && !guideBroken ? dt : -dt) / GUIDE.blendS;
    guideProgress = MathUtils.clamp(guideProgress + step, 0, 1);
    if (guideProgress === 0) return;
    followGuide(dt, fresh);
    const w = guideWeight(guideProgress);
    camera.position.lerp(guideEye, w);
    target.lerp(guideLook, w);
  }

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
    let wanted = nearPlaneFor(distance, softHit, clip);
    const limit = nearPlaneFor(distance, 0, clip);
    if (pressed) wanted = Math.max(wanted, Math.min(PRESSED_NEAR_M, limit));
    if (wanted >= near) near = wanted;
    else near += (wanted - near) * (1 - Math.exp(-cfg.easeOutRate * dt));
    near = Math.min(near, limit);
    if (near - cfg.nearM < 0.01) near = cfg.nearM;
    setNear(near);
  }

  const rig: CameraRig = {
    yaw: 0,
    pitch: cfg.pitchInitialRad,
    distance: cfg.distanceInitialM,
    bias: { distanceM: 0, targetHeightM: 0, pitchRad: 0, fovDeg: 0 },
    applyInput(lookX: number, lookY: number, zoom: number): void {
      if (guideWanted && (lookX !== 0 || lookY !== 0 || zoom !== 0)) guideBroken = true;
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

      let allowed = Math.max(freeDistance(target, offset, wanted), 0.4);
      pressed = allowed < wanted - 0.25 && guideProgress < 0.5;
      if (pressed) allowed = clearOfFacade(allowed);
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
      blendGuide(dt, feet);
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
    setGuide(pose: GuidePose | null): void {
      if (!pose) {
        guideWanted = null;
        guideBroken = false;
        turnFor.set(Number.NaN, 0, 0);
        return;
      }
      guideWanted = { eye: { ...pose.eye }, look: { ...pose.look } };
    },
    guided: () => guideProgress > 0,
  };
  return rig;
}
