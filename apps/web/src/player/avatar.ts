import {
  type BufferGeometry,
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Object3D,
} from 'three';
import { BUILDER_FILE, GIGI_FALLBACK_FILE, GIGI_FILE } from '../assets';
import { CONFIG } from '../config';
import { makeCastIllustration } from '../npc/castIllustration';
import {
  applySeatBend,
  buildSeatPose,
  type SeatBend,
  type SeatPose,
  type SeatPoseOptions,
} from '../npc/seatPose';
import { addDistanceCull, cullLod, isSimpleShown } from '../render/distanceCull';
import { currentDetailTier } from '../render/screenLod';
import { simplifyGeometry, triangleCount } from '../render/simplify';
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

/** Body stance of a character avatar: on foot, seated on a vehicle, or on a seat (sit). */
export type AvatarStance = Stance;

/** State of a character avatar for the debug API. */
export interface AvatarInfo {
  /** Model name, or "placeholder" while it is not shown. */
  model: string;
  /** Dominant clip: idle, walk, run, ride or seat; "none" for the placeholder. */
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
  /** Follow the player's acceleration and turns on foot. */
  playerMotion?: boolean;
  /** Decorative walkers keep moving at constant speed while their rig is distance-culled. */
  constantWalk?: boolean;
  /** Named story actors use their registered art during model loading or pack outages. */
  storyActor?: boolean;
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
   * object, hands forward); 'kick' holds the idle pose standing on a kick's deck; 'stand'
   * returns to idle, walk and run. Harmless before loading.
   */
  setPose(stance: AvatarStance, immediate?: boolean): void;
  /** Advance the animation only, for callers that place `object` themselves. */
  tick(dt: number, speed?: number): void;
  /** Extra head turn about the vertical axis, radians; positive turns towards +x. */
  setHeadYaw(yaw: number): void;
  gesture?(): void;
  /**
   * Sit on a seat: build the seated pose on the loaded skeleton (npc/seatPose.ts, in the frame
   * of `object`, so place it first) and hold it, with a lifted tail written into the geometry
   * until it stands up. Null if the figure cannot sit: not loaded yet, failed, or without leg
   * joints. sit(null) stands up.
   */
  sit(seat: SeatPoseOptions | null, blend?: boolean): SeatPose | null;
  info(): AvatarInfo;
}

/** Create an avatar from a rigged glTF model; loading runs in the background. */
export function createCharacterAvatar(options: CharacterAvatarOptions): CharacterAvatar {
  const root = new Group();
  root.name = 'avatar';
  root.rotation.y = Math.PI;
  const body = addDistanceCull(root, AVATAR.cullDistanceM);
  let placeholder: Avatar | null = options.storyActor
    ? makeCastIllustration(options.name, options.heightM ?? CONFIG.player.heightM)
    : createPlaceholderAvatar();
  if (placeholder) {
    placeholder.object.rotation.y = 0;
    body.add(placeholder.object);
  }
  let model: CharacterModel | null = null;
  let animator: Animator | null = null;
  let stance: AvatarStance = 'stand';
  let headYaw = 0;
  let failed = false;
  let disposed = false;
  /** Meshes with a simplified level, shown while the figure is small on screen. */
  const details: { mesh: Mesh; full: BufferGeometry; simple: BufferGeometry; distant?: BufferGeometry }[] = [];
  let simple = false;
  let distant = false;
  /** Bends that put back the vertices a seated pose moved (a lifted tail). */
  let unbend: SeatBend[] = [];
  let pendingWalkS = 0;
  let walkSpeed = 0;
  const lod = cullLod(root);
  if (lod) {
    lod.sizeM = options.heightM ?? CONFIG.player.heightM;
    lod.onScreenSize = (px) => {
      if (body.visible && pendingWalkS > 0) {
        animator?.update(pendingWalkS, walkSpeed);
        pendingWalkS = 0;
        body.updateMatrixWorld(true);
      }
      const nextSimple = isSimpleShown(px, AVATAR.simple.belowPx[currentDetailTier()], simple);
      const nextDistant = isSimpleShown(px, AVATAR.distant.belowPx, distant);
      if (nextSimple === simple && nextDistant === distant) return;
      simple = nextSimple;
      distant = nextDistant;
      for (const detail of details) {
        if (distant && detail.distant) detail.mesh.geometry = detail.distant;
        else detail.mesh.geometry = simple ? detail.simple : detail.full;
      }
    };
  }
  /** Reduce the heavy meshes of the loaded figure in the background. */
  const addSimpleLevels = (figure: Object3D): void => {
    figure.traverse((node) => {
      const mesh = node as Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const full = mesh.geometry;
      if (triangleCount(full) < AVATAR.simple.minTriangles) return;
      void simplifyGeometry(full, AVATAR.simple).then(
        async (reduced) => {
          if (!reduced) return;
          if (disposed || mesh.geometry !== full) {
            reduced.dispose();
            return;
          }
          const detail: (typeof details)[number] = { mesh, full, simple: reduced };
          details.push(detail);
          if (simple) mesh.geometry = reduced;
          if (triangleCount(reduced) < AVATAR.simple.minTriangles) return;
          const far = await simplifyGeometry(reduced, AVATAR.distant);
          if (!far) return;
          if (disposed) {
            far.dispose();
            return;
          }
          detail.distant = far;
          if (distant) mesh.geometry = far;
        },
      ).catch(() => undefined);
    });
  };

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
      animator = createAnimator(loaded, options.playerMotion);
      animator.setStance(stance, true);
      animator.setHeadYaw(headYaw);
      placeholder?.dispose();
      placeholder = null;
      body.add(loaded.object);
      addSimpleLevels(loaded.object);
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
      // On a vehicle the vehicle places the figure; a detached one follows the pose.
      const riding = stance === 'ride' || stance === 'kick';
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
      walkSpeed = pose.onGround ? pose.speed : 0;
      if (options.constantWalk && animator && !body.visible) {
        pendingWalkS += dt;
        if (pendingWalkS < 0.2) return;
        animator.update(pendingWalkS, walkSpeed);
      } else {
        animator?.update(dt + pendingWalkS, walkSpeed, pose);
      }
      pendingWalkS = 0;
    },
    tick(dt: number, speed = 0): void {
      animator?.update(dt, speed);
    },
    gesture: () => animator?.gesture(),
    setHeadYaw(yaw: number): void {
      headYaw = yaw;
      animator?.setHeadYaw(yaw);
    },
    setPose(next: AvatarStance, immediate = false): void {
      stance = next === 'ride' || next === 'kick' ? next : 'stand';
      animator?.setStance(stance, immediate);
    },
    sit(seat: SeatPoseOptions | null, blend = false): SeatPose | null {
      const figure = model;
      // The pose measures the standing geometry.
      for (const bend of unbend) applySeatBend(bend);
      unbend = [];
      const pose =
        seat && figure && animator
          ? animator.withIdlePose(() => buildSeatPose(figure, seat))
          : null;
      if (!pose?.seated) {
        if (stance === 'sit') {
          stance = 'stand';
          animator?.setStance('stand', true);
        }
        animator?.setSeat(null);
        return null;
      }
      animator?.setSeat(pose.clip);
      stance = 'sit';
      animator?.setStance('sit', !blend);
      unbend = pose.bends.map(applySeatBend);
      return pose;
    },
    info(): AvatarInfo {
      const state = animator?.info();
      return {
        model: model ? options.name : options.storyActor && placeholder
          ? `${options.name} (illustration)` : 'placeholder',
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
      for (const detail of details) {
        detail.mesh.geometry = detail.full;
        detail.simple.dispose();
        detail.distant?.dispose();
      }
      details.length = 0;
      model?.dispose();
      model = null;
    },
  };
  return avatar;
}

/** The player figure "Builder"; baseUrl is the asset base URL. */
export function createBuilderAvatar(
  baseUrl = './',
  onError?: (message: string) => void,
): CharacterAvatar {
  return createCharacterAvatar({
    name: 'builder',
    playerMotion: true,
    storyActor: true,
    url: `${baseUrl}${BUILDER_FILE}`,
    onError,
  });
}

/**
 * Gigi for the intro: the 1024 px build from the asset folder, else the 512 px file in git, so
 * a fresh clone without the asset folder still shows him.
 */
export function createGigiAvatar(
  baseUrl = './',
  onError?: (message: string) => void,
): CharacterAvatar {
  return createCharacterAvatar({
    name: 'gigi',
    storyActor: true,
    url: `${baseUrl}${GIGI_FILE}`,
    onError,
    load: (url, heightM, fixes) =>
      loadCharacterModel(url, heightM, fixes).catch(() =>
        loadCharacterModel(`${baseUrl}${GIGI_FALLBACK_FILE}`, heightM, fixes),
      ),
  });
}
