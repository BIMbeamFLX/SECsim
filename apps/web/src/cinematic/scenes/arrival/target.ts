/**
 * The game side of the arrival handover: the trailer behind the ridden scooter (empty on the
 * Sunday arrival, Gigi in it once he rides along) and the soft blocker behind the start. Goal beacon, hint and lines go to the story
 * (src/objectives), which runs the ride to the flat and what follows. The game builds it once
 * and calls update() every frame; the intro applies the handover to `target`.
 */
import type { Scene } from 'three';
import type { OrbitView, PhotoPose } from '../../../player/camera';
import type { TowPose } from '../../../vehicles/trailer';
import type { ArrivalHandover, HandoverTarget } from './handover';
import { createGameTrailer, type GameTrailer } from './ingame';

/** The story hooks the handover drives. */
export interface ArrivalStory {
  /** The first goal is set: start the ride to the flat, with Gigi in the trailer or alone. */
  beginRide(withGigi: boolean): void;
  /** Control is handed over. */
  beginPlay(): void;
  hint(text: string, seconds?: number): void;
  say(speaker: string, text: string): void;
}

/** What the arrival target needs from the game. */
export interface ArrivalTargetOptions {
  scene: Scene;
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
  story: ArrivalStory;
  /** Control passes to the player (natural end or skip); e.g. the wallet books the swap. */
  onPlay?: () => void;
  onError?: (message: string) => void;
}

/** The arrival handover inside the game. */
export interface ArrivalTarget {
  readonly target: HandoverTarget;
  /** Trailer, labels and blocker; player is where the camera follows. */
  update(dt: number, player: { x: number; z: number }): void;
  /** Gigi gets off the trailer; returns where he stands, or null without a seated Gigi. */
  dropPassenger(): { x: number; z: number } | null;
  dispose(): void;
}

/** Gigi stops pointing once the player is this close to the goal, metres. */
const GOAL_REACHED_M = 30;
/** Location labels come back once the player is this far from the start, metres. */
const LABELS_BACK_M = 60;
/** Gigi steps off this far to the side of the trailer, metres. */
const STEP_OFF_M = 1.1;

/** Build the game side of the handover; nothing shows until the intro applies it. */
export function createArrivalTarget(options: ArrivalTargetOptions): ArrivalTarget {
  const { story } = options;
  let trailer: GameTrailer | null = null;
  let goal: ArrivalHandover['goal'] | null = null;
  let blocker: ArrivalHandover['blocker'] | null = null;
  let insideBlocker = false;
  let start: { x: number; z: number } | null = null;
  let passenger = false;

  const target: HandoverTarget = {
    setTime: (hours) => options.setTime(hours),
    mountScooterAt(pose): boolean {
      start = { x: pose.x, z: pose.z };
      options.setLabelsHidden(true);
      return options.placeRider(pose.x, pose.z, pose.heading);
    },
    attachTrailer(state): boolean {
      passenger = state.passenger === 'gigi';
      if (!trailer) {
        trailer = createGameTrailer({
          parent: options.scene,
          heightAt: options.heightAt,
          baseUrl: options.baseUrl,
          pointAt: goal,
          onError: options.onError,
        });
      }
      trailer.setPassenger(passenger);
      if (passenger) options.setNpcHidden('gigi', true);
      return true;
    },
    setGoal(next): void {
      goal = next;
      trailer?.setPointAt(next);
      story.beginRide(passenger);
    },
    setView: (view) => options.setView(view),
    photo: (pose) => options.photo(pose),
    showHint: (text) => story.hint(text),
    say: (speaker, text) => story.say(speaker, text),
    addSoftBlocker(next): void {
      blocker = next;
    },
    beginPlay(): void {
      story.beginPlay();
      options.onPlay?.();
    },
  };

  return {
    target,
    update(dt: number, player: { x: number; z: number }): void {
      const tow = options.towPose();
      if (trailer && tow) trailer.update(dt, tow, tow.speed);
      if (trailer && goal && Math.hypot(player.x - goal.x, player.z - goal.z) < GOAL_REACHED_M) {
        trailer.setPointAt(null);
      }
      if (start && Math.hypot(player.x - start.x, player.z - start.z) > LABELS_BACK_M) {
        start = null;
        options.setLabelsHidden(false);
      }
      if (blocker) {
        const inside = Math.hypot(player.x - blocker.x, player.z - blocker.z) < blocker.radiusM;
        if (inside && !insideBlocker) story.say(blocker.speaker, blocker.line);
        insideBlocker = inside;
      }
    },
    dropPassenger(): { x: number; z: number } | null {
      if (!trailer?.seated) return null;
      trailer.setPassenger(false);
      trailer.setPointAt(null);
      const body = trailer.model.object;
      const heading = body.rotation.y;
      // Step off on the kerb side (right of the direction of travel).
      return {
        x: body.position.x - Math.cos(heading) * STEP_OFF_M,
        z: body.position.z + Math.sin(heading) * STEP_OFF_M,
      };
    },
    dispose(): void {
      trailer?.dispose();
      trailer = null;
    },
  };
}
