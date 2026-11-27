/**
 * End of the intro and start of play (storyboard docs/INTRO.md section 5): the player sits on
 * the scooter on the seafront, Avenida do Mar, about 0.8 km by road before the flat (moved
 * from Avenida Santiago Menor, 2.4 km, to shorten the start; docs/FIRST-HOUR.md 4.1), Gigi
 * rides in the trailer, the goal beacon stands over the flat. Skip lands in exactly this
 * state. Pure functions.
 */
import { CONFIG } from '../../../config';
import { lineText } from '../../script/text';
import type { OrbitView, PhotoPose } from '../../../player/camera';
import { SCOOTER } from '../../../vehicles/config';
import { straightBehind, type TowPose, type TrailerState } from '../../../vehicles/trailer';
import type { Road, WorldLocation } from '../../../world/format';

/** Tunables of the handover. */
export const HANDOVER = {
  /** Wanted spawn, local metres; snapped onto the nearest road for vehicles. */
  spawnHint: { x: 612, z: 1118 },
  /** Road kinds the scooter may start on. */
  roadKinds: ['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential'],
  searchRadiusM: 40,
  /** Number of the goal location ("Flat" in locations.json). */
  goalNr: 3,
  goalLabel: lineText('arrival.s27.goal'),
  /** Solar hours (the game clock): golden light at the arrival. */
  hours: 17.5,
  /** Follow view: yaw offset from straight behind, elevation and orbit distance (no bias). */
  viewSideRad: -0.45,
  viewPitchRad: 0.3,
  viewDistanceM: 6.2,
  hint: lineText('arrival.s27.hint'),
  line: { speaker: 'GIGI', text: lineText('arrival.s27.flat') },
  /** Soft blocker behind the start: turn back before the bay edge. */
  blocker: { backM: 90, radiusM: 45, line: lineText('arrival.s27.blocker') },
  /** Where Gigi stands if a game cannot seat him in the trailer: beside the scooter. */
  gigiSideM: 1.6,
} as const;

/** Everything the game needs to start play after the intro. */
export interface ArrivalHandover {
  /** The ridden scooter and the player on it. */
  scooter: TowPose & { mounted: true };
  trailer: TrailerState & { passenger: 'gigi' };
  /** Gigi as a standing NPC beside the scooter, for games without a trailer seat. */
  gigiStanding: { x: number; z: number; facing: number };
  goal: { nr: number; x: number; y: number; z: number; label: string };
  hours: number;
  /** Follow camera orbit for the first playable frame. */
  view: Required<OrbitView>;
  hint: string;
  line: { speaker: string; text: string };
  blocker: { x: number; z: number; radiusM: number; line: string };
}

/** What arrivalHandover reads from the world. */
export interface HandoverWorld {
  roads: readonly Road[];
  locations: readonly WorldLocation[];
  heightAt(x: number, z: number): number;
}

/** Nearest point on a road centre line of an allowed kind, with the segment direction. */
export function nearestRoadPoint(
  roads: readonly Road[],
  x: number,
  z: number,
  radiusM: number,
  kinds: readonly string[],
): { x: number; z: number; dx: number; dz: number; road: Road } | null {
  let best: { x: number; z: number; dx: number; dz: number; road: Road } | null = null;
  let bestDistance = radiusM;
  for (const road of roads) {
    if (road.tunnel || !kinds.includes(road.kind)) continue;
    for (let i = 0; i + 1 < road.points.length; i += 1) {
      const [ax, az] = road.points[i];
      const [bx, bz] = road.points[i + 1];
      const sx = bx - ax;
      const sz = bz - az;
      const length2 = sx * sx + sz * sz;
      if (length2 < 1e-9) continue;
      const t = Math.min(Math.max(((x - ax) * sx + (z - az) * sz) / length2, 0), 1);
      const px = ax + sx * t;
      const pz = az + sz * t;
      const distance = Math.hypot(px - x, pz - z);
      if (distance <= bestDistance) {
        const length = Math.sqrt(length2);
        bestDistance = distance;
        best = { x: px, z: pz, dx: sx / length, dz: sz / length, road };
      }
    }
  }
  return best;
}

/** Compute the handover state from the world data. Throws if the spawn road is missing. */
export function arrivalHandover(world: HandoverWorld): ArrivalHandover {
  const hint = HANDOVER.spawnHint;
  const road = nearestRoadPoint(world.roads, hint.x, hint.z, HANDOVER.searchRadiusM,
    HANDOVER.roadKinds);
  if (!road) throw new Error('arrival handover: no road near the spawn hint');
  const goalLocation = world.locations.find((location) => location.nr === HANDOVER.goalNr);
  if (!goalLocation) throw new Error(`arrival handover: location ${HANDOVER.goalNr} missing`);
  // Face the direction of the segment that points towards the goal (downhill into the bay).
  const toGoalX = goalLocation.x - road.x;
  const toGoalZ = goalLocation.z - road.z;
  const sign = road.dx * toGoalX + road.dz * toGoalZ >= 0 ? 1 : -1;
  const heading = Math.atan2(road.dx * sign, road.dz * sign);
  const scooter = {
    x: road.x,
    y: world.heightAt(road.x, road.z),
    z: road.z,
    heading,
    mounted: true as const,
  };
  const trailer = { ...straightBehind(scooter), passenger: 'gigi' as const };
  const rightX = -Math.cos(heading);
  const rightZ = Math.sin(heading);
  const gigiX = scooter.x + rightX * HANDOVER.gigiSideM;
  const gigiZ = scooter.z + rightZ * HANDOVER.gigiSideM;
  const backX = -Math.sin(heading);
  const backZ = -Math.cos(heading);
  return {
    scooter,
    trailer,
    gigiStanding: { x: gigiX, z: gigiZ, facing: Math.atan2(scooter.x - gigiX, scooter.z - gigiZ) },
    goal: {
      nr: goalLocation.nr,
      x: goalLocation.x,
      y: world.heightAt(goalLocation.x, goalLocation.z),
      z: goalLocation.z,
      label: HANDOVER.goalLabel,
    },
    hours: HANDOVER.hours,
    view: {
      yaw: heading + Math.PI + HANDOVER.viewSideRad,
      pitch: HANDOVER.viewPitchRad,
      distance: HANDOVER.viewDistanceM,
    },
    hint: HANDOVER.hint,
    line: { ...HANDOVER.line },
    blocker: {
      x: scooter.x + backX * HANDOVER.blocker.backM,
      z: scooter.z + backZ * HANDOVER.blocker.backM,
      radiusM: HANDOVER.blocker.radiusM,
      line: HANDOVER.blocker.line,
    },
  };
}

/**
 * Pose of the follow camera in the frame right after the photo camera is released: the rig's
 * formula with the riding bias of a scooter at rest, at the orbit distance without the bias
 * (the rig eases out to the full distance afterwards). Obstructions are not considered.
 */
export function followCameraPose(handover: ArrivalHandover): PhotoPose {
  const cfg = CONFIG.camera;
  const { scooter, view } = handover;
  const targetY = scooter.y + cfg.targetHeightM + SCOOTER.camera.targetHeightM;
  const pitch = Math.min(Math.max(view.pitch + SCOOTER.camera.pitchRad, cfg.pitchMinRad),
    cfg.pitchMaxRad);
  const cos = Math.cos(pitch);
  const d = view.distance;
  return {
    x: scooter.x + Math.sin(view.yaw) * cos * d,
    y: targetY + Math.sin(pitch) * d,
    z: scooter.z + Math.cos(view.yaw) * cos * d,
    lookX: scooter.x,
    lookY: targetY,
    lookZ: scooter.z,
    fov: cfg.fovDeg,
  };
}

function smooth(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
}

/**
 * Shot 26: crane from high over the east edge of the bay down to the follow camera.
 * u runs from 0 to 1 over the shot; at u = 1 the pose equals followCameraPose.
 */
export function bayRevealPose(handover: ArrivalHandover, u: number): PhotoPose {
  const end = followCameraPose(handover);
  const { scooter, goal } = handover;
  const backX = -Math.sin(scooter.heading);
  const backZ = -Math.cos(scooter.heading);
  const k = smooth(u);
  const ease = 1 - (1 - k) * (1 - k);
  const start = {
    x: scooter.x + backX * 26 - backZ * 6,
    y: scooter.y + 34,
    z: scooter.z + backZ * 26 + backX * 6,
  };
  const far = {
    x: scooter.x + (goal.x - scooter.x) * 0.45,
    y: goal.y + 40,
    z: scooter.z + (goal.z - scooter.z) * 0.45 + 120,
  };
  const mix = (a: number, b: number, w: number): number => a + (b - a) * w;
  return {
    x: mix(start.x, end.x, ease),
    y: mix(start.y, end.y, k),
    z: mix(start.z, end.z, ease),
    lookX: mix(far.x, end.lookX, k),
    lookY: mix(far.y, end.lookY, k),
    lookZ: mix(far.z, end.lookZ, k),
    fov: mix(42, end.fov ?? CONFIG.camera.fovDeg, k),
  };
}

/** The part of the game a handover is applied to; the integrator implements it. */
export interface HandoverTarget {
  setTime(hours: number): void;
  /** Seat the player on a scooter at the pose; false if that is not possible. */
  mountScooterAt(pose: TowPose): boolean;
  /** Hitch the trailer behind the ridden scooter, with Gigi seated in it. */
  attachTrailer(state: ArrivalHandover['trailer']): boolean;
  /** Fallback when no trailer could be attached: Gigi stands beside the scooter. */
  placeGigi(spot: ArrivalHandover['gigiStanding']): void;
  setGoal(goal: ArrivalHandover['goal']): void;
  setView(view: Required<OrbitView>): void;
  /** Release a detached camera; null follows the player. */
  photo(pose: PhotoPose | null): void;
  showHint(text: string): void;
  say(speaker: string, text: string): void;
  addSoftBlocker(blocker: ArrivalHandover['blocker']): void;
  /** Control passes to the player: the story starts (compact HUD); optional. */
  beginPlay?(): void;
}

/** Apply the world state of the handover (shot 26 start, or skip); the camera stays as it is. */
export function applyHandoverWorld(target: HandoverTarget, handover: ArrivalHandover): void {
  target.setTime(handover.hours);
  target.mountScooterAt(handover.scooter);
  if (!target.attachTrailer(handover.trailer)) target.placeGigi(handover.gigiStanding);
  target.setGoal(handover.goal);
  target.addSoftBlocker(handover.blocker);
  target.setView(handover.view);
}

/** Hand control over (shot 27, or right after a skip): free camera off, one hint, one line. */
export function startPlay(target: HandoverTarget, handover: ArrivalHandover): void {
  target.photo(null);
  target.setView(handover.view);
  target.beginPlay?.();
  target.showHint(handover.hint);
  target.say(handover.line.speaker, handover.line.text);
}
