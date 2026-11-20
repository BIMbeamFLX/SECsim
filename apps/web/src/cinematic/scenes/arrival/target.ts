/**
 * The game side of the arrival handover: trailer with Gigi behind the ridden scooter, the goal
 * beacon, a short HUD line and the soft blocker behind the start. The game builds it once and
 * calls update() every frame; the intro applies the handover to `target`.
 */
import type { Scene } from 'three';
import type { OrbitView, PhotoPose } from '../../../player/camera';
import type { TowPose } from '../../../vehicles/trailer';
import type { ArrivalHandover, HandoverTarget } from './handover';
import { createGameTrailer, type GameTrailer } from './ingame';
import { createKit } from './kit';
import { type Beacon, createBeacon } from './props';

/** What the arrival target needs from the game. */
export interface ArrivalTargetOptions {
  scene: Scene;
  hudContainer: HTMLElement;
  baseUrl: string;
  heightAt(x: number, z: number): number;
  setTime(hours: number): void;
  setView(view: OrbitView): void;
  photo(pose: PhotoPose | null): void;
  /** Seat the player on a scooter at the pose; false if not possible. */
  placeRider(x: number, z: number, heading: number): boolean;
  /** Pose and speed of the scooter the trailer hangs on, or null. */
  towPose(): (TowPose & { speed: number }) | null;
  /** Hide or show an NPC of the world by id (Gigi rides in the trailer instead). */
  setNpcHidden(id: string, hidden: boolean): void;
  /** Hide or show the location labels, so the first frame shows only the goal. */
  setLabelsHidden(hidden: boolean): void;
  onError?: (message: string) => void;
}

/** The arrival handover inside the game. */
export interface ArrivalTarget {
  readonly target: HandoverTarget;
  /** Trailer, beacon, HUD line and blocker; player is where the camera follows. */
  update(dt: number, player: { x: number; z: number }): void;
  dispose(): void;
}

/** Seconds a HUD line from the handover stays on screen. */
const LINE_S = 5;
/** The beacon goes once the player is this close to the goal, metres. */
const GOAL_REACHED_M = 30;
/** Location labels come back once the player is this far from the start, metres. */
const LABELS_BACK_M = 60;

/** Build the game side of the handover; nothing shows until the intro applies it. */
export function createArrivalTarget(options: ArrivalTargetOptions): ArrivalTarget {
  const kit = createKit();
  let trailer: GameTrailer | null = null;
  let beacon: Beacon | null = null;
  let goal: ArrivalHandover['goal'] | null = null;
  let blocker: ArrivalHandover['blocker'] | null = null;
  let insideBlocker = false;
  let elapsed = 0;
  let lineS = 0;
  let start: { x: number; z: number } | null = null;

  const panel = document.createElement('div');
  panel.className = 'hud-panel';
  panel.style.cssText = 'left:50%;bottom:120px;transform:translateX(-50%);display:none';
  options.hudContainer.append(panel);

  function show(text: string): void {
    panel.textContent = text;
    panel.style.display = '';
    lineS = LINE_S;
  }

  const target: HandoverTarget = {
    setTime: (hours) => options.setTime(hours),
    mountScooterAt(pose): boolean {
      start = { x: pose.x, z: pose.z };
      options.setLabelsHidden(true);
      return options.placeRider(pose.x, pose.z, pose.heading);
    },
    attachTrailer(): boolean {
      if (!trailer) {
        trailer = createGameTrailer({
          parent: options.scene,
          heightAt: options.heightAt,
          baseUrl: options.baseUrl,
          pointAt: goal,
          onError: options.onError,
        });
      }
      options.setNpcHidden('gigi', true);
      return true;
    },
    placeGigi: () => options.setNpcHidden('gigi', false),
    setGoal(next): void {
      goal = next;
      if (!beacon) {
        beacon = createBeacon(kit, next.label);
        options.scene.add(beacon.object);
      }
      beacon.object.position.set(next.x, next.y, next.z);
      trailer?.setPointAt(next);
    },
    setView: (view) => options.setView(view),
    photo: (pose) => options.photo(pose),
    showHint: (text) => show(text),
    say: (speaker, text) => show(`${speaker.toUpperCase()}: ${text}`),
    addSoftBlocker(next): void {
      blocker = next;
    },
  };

  return {
    target,
    update(dt: number, player: { x: number; z: number }): void {
      elapsed += dt;
      const tow = options.towPose();
      if (trailer && tow) trailer.update(dt, tow, tow.speed);
      beacon?.update(elapsed);
      if (beacon && goal && Math.hypot(player.x - goal.x, player.z - goal.z) < GOAL_REACHED_M) {
        beacon.object.removeFromParent();
        beacon = null;
        trailer?.setPointAt(null);
      }
      if (start && Math.hypot(player.x - start.x, player.z - start.z) > LABELS_BACK_M) {
        start = null;
        options.setLabelsHidden(false);
      }
      if (blocker) {
        const inside = Math.hypot(player.x - blocker.x, player.z - blocker.z) < blocker.radiusM;
        if (inside && !insideBlocker) show(`GIGI: ${blocker.line}`);
        insideBlocker = inside;
      }
      if (lineS > 0) {
        lineS -= dt;
        if (lineS <= 0) panel.style.display = 'none';
      }
    },
    dispose(): void {
      trailer?.dispose();
      trailer = null;
      beacon?.object.removeFromParent();
      beacon = null;
      panel.remove();
      kit.dispose();
    },
  };
}
