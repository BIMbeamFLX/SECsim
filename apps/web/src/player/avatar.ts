import {
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Object3D,
} from 'three';
import { CONFIG } from '../config';
import { addDistanceCull } from '../render/distanceCull';
import { type Animator, createAnimator, type Stance } from './avatar/animator';
import { turnTowards } from './avatar/locomotion';
import {
  type CharacterModel,
  type CharacterTint,
  type DepthFix,
  loadCharacterModel,
  tintCharacter,
} from './avatar/model';
import { AVATAR } from './avatar/settings';
import { describeLoadError } from './avatar/warning';

/** What an avatar needs to know each frame. */
export interface AvatarPose {
  x: number;
  /** Height of the ground under the feet. */
  y: number;
  z: number;
  speed: number;
  /** Walking direction, radians; 0 looks towards +z. */
  heading: number;
  onGround: boolean;
}

/** Visual stand-in for the player. Swap the factory to plug in a glTF avatar later. */
export interface Avatar {
  /** Root object; its origin is at the feet. */
  readonly object: Object3D;
  update(dt: number, pose: AvatarPose): void;
  dispose(): void;
}

/** Placeholder figure: a capsule body with a head, 1.75 m tall. */
export function createPlaceholderAvatar(): Avatar {
  const { heightM, turnRate } = CONFIG.player;
  const headRadius = 0.13;
  const bodyRadius = 0.24;
  const bodyHeight = heightM - headRadius * 2 - 0.03;

  const root = new Group();
  root.name = 'avatar';
  const bodyMaterial = new MeshStandardMaterial({ color: 0xf7931a, roughness: 0.7 });
  const headMaterial = new MeshStandardMaterial({ color: 0xe9c4a0, roughness: 0.8 });
  const bodyGeometry = new CapsuleGeometry(bodyRadius, bodyHeight - bodyRadius * 2, 6, 14);
  const headGeometry = new SphereGeometry(headRadius, 16, 12);
  const noseGeometry = new SphereGeometry(0.04, 8, 6);

  const body = new Mesh(bodyGeometry, bodyMaterial);
  body.position.y = bodyHeight / 2;
  const head = new Mesh(headGeometry, headMaterial);
  head.position.y = bodyHeight + headRadius + 0.03;
  const nose = new Mesh(noseGeometry, headMaterial);
  nose.position.set(0, head.position.y, headRadius);
  for (const mesh of [body, head, nose]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  root.rotation.y = Math.PI;
  let stride = 0;

  return {
    object: root,
    update(dt: number, pose: AvatarPose): void {
      stride += pose.speed * dt * 2.2;
      const bob = pose.onGround ? Math.abs(Math.sin(stride)) * Math.min(pose.speed, 8) * 0.008 : 0;
      root.position.set(pose.x, pose.y + bob, pose.z);
      if (pose.speed > 0.2) {
        const delta =
          ((pose.heading - root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        root.rotation.y += delta * (1 - Math.exp(-turnRate * dt));
      }
    },
    dispose(): void {
      root.removeFromParent();
      bodyGeometry.dispose();
      headGeometry.dispose();
      noseGeometry.dispose();
      bodyMaterial.dispose();
      headMaterial.dispose();
    },
  };
}

/** Body stance of a character avatar: on foot, or seated on a vehicle. */
export type AvatarStance = Stance;

/** State of a character avatar for the debug API. */
export interface AvatarInfo {
  /** Model name, or "placeholder" while it is not shown. */
  model: string;
  /** Dominant clip: idle, walk, run or ride; "none" for the placeholder. */
  clip: string;
  loaded: boolean;
  /** True once loading has failed; the placeholder then stays. */
  failed: boolean;
  stance: AvatarStance;
  /** Actual speed over the natural speed of the clip blend; 1 means no stretching. */
  rate: number;
  /** Natural ground speed of the walk and run clips, m/s; 0 until loaded. */
  walkMps: number;
  runMps: number;
  /** Height of the hip joint above the origin in the seated pose, metres; 0 until loaded. */
  rideHipHeightM: number;
}

/** Options of createCharacterAvatar. */
export interface CharacterAvatarOptions {
  /** Short model name for the debug API. */
  name: string;
  /** URL of the rigged glTF file with idle, walk and run clips. */
  url: string;
  /** Body height the model is scaled to, metres; default CONFIG.player.heightM. */
  heightM?: number;
  /** Called once if the model cannot be loaded. */
  onError?: (message: string) => void;
  /** Corrections for meshes of the file that stick out of the body. */
  depthFixes?: readonly DepthFix[];
  /** Recolours the loaded figure; the file's colours stay if omitted. */
  tint?: CharacterTint;
  /** Replaces the glTF loader, for tests. */
  load?: typeof loadCharacterModel;
}

/** A rigged, animated avatar that shows the placeholder until its model has loaded. */
export interface CharacterAvatar extends Avatar {
  /** Resolves to true once the model is shown, false if loading failed. */
  readonly ready: Promise<boolean>;
  /**
   * 'ride' stops the locomotion clips and blends into a seated pose (soles on y = 0 of the
   * object, hands forward); 'stand' returns to idle, walk and run. Harmless before loading.
   */
  setPose(stance: AvatarStance, immediate?: boolean): void;
  /** Advance the animation only, for callers that place `object` themselves. */
  tick(dt: number, speed?: number): void;
  /** Extra head turn about the vertical axis, radians; positive turns towards +x. */
  setHeadYaw(yaw: number): void;
  info(): AvatarInfo;
}

/** Create an avatar from a rigged glTF model; loading runs in the background. */
export function createCharacterAvatar(options: CharacterAvatarOptions): CharacterAvatar {
  const root = new Group();
  root.name = 'avatar';
  root.rotation.y = Math.PI;
  const body = addDistanceCull(root, AVATAR.cullDistanceM);
  let placeholder: Avatar | null = createPlaceholderAvatar();
  placeholder.object.rotation.y = 0;
  body.add(placeholder.object);
  let model: CharacterModel | null = null;
  let animator: Animator | null = null;
  let stance: AvatarStance = 'stand';
  let headYaw = 0;
  let failed = false;
  let disposed = false;

  const ready = (options.load ?? loadCharacterModel)(
    options.url,
    options.heightM ?? CONFIG.player.heightM,
    options.depthFixes,
  ).then(
    (loaded) => {
      if (disposed) {
        loaded.dispose();
        return false;
      }
      model = loaded;
      if (options.tint) tintCharacter(loaded.object, options.tint);
      animator = createAnimator(loaded);
      animator.setStance(stance, true);
      animator.setHeadYaw(headYaw);
      placeholder?.dispose();
      placeholder = null;
      body.add(loaded.object);
      return true;
    },
    (error: unknown) => {
      failed = true;
      const reason = describeLoadError(error);
      if (!disposed) options.onError?.(`Avatar "${options.name}" could not be loaded: ${reason}`);
      return false;
    },
  );

  /** True while another system has taken the figure out of the scene root, e.g. onto a seat. */
  const isAttached = (): boolean => !!root.parent && root.parent.type !== 'Scene';

  const avatar: CharacterAvatar = {
    object: root,
    ready,
    update(dt: number, pose: AvatarPose): void {
      const riding = stance === 'ride';
      if (!(riding && isAttached())) {
        root.position.set(pose.x, pose.y, pose.z);
        if (riding) root.rotation.y = pose.heading;
        else if (pose.speed > 0.2) {
          root.rotation.y = turnTowards(
            root.rotation.y,
            pose.heading,
            CONFIG.player.turnRate,
            dt,
          );
        }
      }
      placeholder?.update(dt, { ...pose, x: 0, y: 0, z: 0, heading: 0 });
      animator?.update(dt, pose.onGround ? pose.speed : 0);
    },
    tick(dt: number, speed = 0): void {
      animator?.update(dt, speed);
    },
    setHeadYaw(yaw: number): void {
      headYaw = yaw;
      animator?.setHeadYaw(yaw);
    },
    setPose(next: AvatarStance, immediate = false): void {
      stance = next === 'ride' ? 'ride' : 'stand';
      animator?.setStance(stance, immediate);
    },
    info(): AvatarInfo {
      const state = animator?.info();
      return {
        model: model ? options.name : 'placeholder',
        clip: state?.clip ?? 'none',
        loaded: model !== null,
        failed,
        stance,
        rate: state?.rate ?? 1,
        walkMps: state?.walkMps ?? 0,
        runMps: state?.runMps ?? 0,
        rideHipHeightM: state?.rideHipHeightM ?? 0,
      };
    },
    dispose(): void {
      disposed = true;
      root.removeFromParent();
      placeholder?.dispose();
      placeholder = null;
      animator?.dispose();
      animator = null;
      model?.dispose();
      model = null;
    },
  };
  return avatar;
}

/** The face disc of the Builder file stands in front of the hood rim: set it and the eyes back. */
export const BUILDER_DEPTH_FIXES: readonly DepthFix[] = [
  { mesh: 'Builder_FaceVoid', shiftM: -0.011, flatten: 0.3 },
  { mesh: 'Builder_Eye', shiftM: -0.024 },
];

/** The player figure "Builder"; baseUrl is the app base URL. */
export function createBuilderAvatar(
  baseUrl = './',
  onError?: (message: string) => void,
): CharacterAvatar {
  return createCharacterAvatar({
    name: 'builder',
    url: `${baseUrl}models/builder.glb`,
    onError,
    depthFixes: BUILDER_DEPTH_FIXES,
  });
}
