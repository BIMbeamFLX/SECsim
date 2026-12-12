/**
 * The white rabbit in the world (TECH-WALK section 5, W1-DEMO-SPEC 5.1): the approved rabbit
 * (assets-incoming/2d/b5-rb-*, Felix 2026-12-01: "Hase passt") as foot-anchored cutouts, as the
 * cast cutouts stand in the world (npc/castIllustration.ts): `run` while it leads, `sit` while it
 * waits, bobbing, tilting and squashing with the hop of walk/rabbit.ts. The picture is mirrored
 * for the camera that draws it, so it faces the way it runs and turns to the player when it
 * looks back. Until both cutouts have loaded, and for good when they fail, the code-built rabbit
 * (walk/rabbit.model.ts) takes the same pose. Never a broken picture.
 */
import {
  AdditiveBlending,
  type Camera,
  CanvasTexture,
  Group,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
} from 'three';
import { type Art2dKey, loadArt2d } from '../../art2d';
import type { RabbitPose } from '../../walk/rabbit';
import { createRabbitModel, disposeRabbitModel, poseRabbit } from '../../walk/rabbit.model';

/** The two cutouts of the rabbit (ORDERS-b5 R, b5-rb-cutout): the native pictures face right. */
export const RABBIT_ART = {
  run: 'world-rabbit-run',
  sit: 'world-rabbit-sit',
} as const satisfies Record<'run' | 'sit', Art2dKey>;

/**
 * Edge of the cutouts' square, metres: the running body spans 470 of the master's 512 px, so it
 * is 0.6 m long, the length of the code-built rabbit (TECH-WALK section 5, scale 1.5).
 */
export const RABBIT_SPRITE_M = 0.64;

/**
 * While it leads the ride the rabbit is a storybook rabbit: bigger than life and lit by a warm
 * glow (gold reads on the pale calcada where white does not), so it reads at 12 m behind the
 * crew and the herd (review of 2026-12-11: a white speck). scale multiplies RABBIT_SPRITE_M;
 * the glow is glowScale of the picture, at glowOpacity.
 */
export const RABBIT_LEAD = { scale: 1.9, glowScale: 1.6, glowOpacity: 0.8 } as const;

/** The feet stand 21 px above the bottom of the 512 px masters, in both pictures. */
const FEET_UP = 21 / 512;

/** Seen this much from the side (sine of the angle), the picture faces the way it looks. */
const SIDE_MIN = 0.35;
/** Looking at the camera this far beside the middle of the picture, it turns inwards, metres. */
const MIDDLE_M = 0.5;

/** Which picture a pose shows: `run` while it leads (its ears lie back with speed). */
export function rabbitArtFor(pose: RabbitPose): 'run' | 'sit' {
  return pose.ears > 0 ? 'run' : 'sit';
}

/** The camera on the ground: where it stands and its right (any length). */
export interface GroundView {
  x: number;
  z: number;
  rightX: number;
  rightZ: number;
}

/**
 * Which way the picture faces on screen, 1 right or -1 left. Seen from the side it faces the
 * way the rabbit looks. Looking at the camera, it turns to the middle of the picture, so a
 * rabbit that looks back at the player looks back on screen too. Running away from the camera,
 * or right in the middle, it keeps `last`.
 */
export function spriteFacing(
  pose: Pick<RabbitPose, 'x' | 'z' | 'yaw'>,
  view: GroundView,
  last: 1 | -1,
): 1 | -1 {
  const length = Math.hypot(view.rightX, view.rightZ);
  if (length < 1e-6) return last;
  const rx = view.rightX / length;
  const rz = view.rightZ / length;
  const lookX = Math.sin(pose.yaw);
  const lookZ = Math.cos(pose.yaw);
  const side = lookX * rx + lookZ * rz;
  if (Math.abs(side) >= SIDE_MIN) return side > 0 ? 1 : -1;
  // The camera looks along its right turned a quarter: (rz, -rx) on the ground.
  const towardCamera = lookX * rz - lookZ * rx < 0;
  if (!towardCamera) return last;
  const across = (pose.x - view.x) * rx + (pose.z - view.z) * rz;
  if (Math.abs(across) < MIDDLE_M) return last;
  return across > 0 ? -1 : 1;
}

/** The rabbit of the Walk; add `object` to the scene. */
export interface WorldRabbit {
  readonly object: Group;
  /** 'model' until both cutouts have loaded, then 'art'. */
  readonly skin: 'model' | 'art';
  /** Start loading the cutouts, so the first pose shows them. */
  preload(): void;
  /** Put a pose on the ground at groundY; `lead` while it leads the ride: bigger, glowing. */
  show(pose: RabbitPose, groundY: number, lead?: boolean): void;
  hide(): void;
  dispose(): void;
}

/** A texture of a loaded cutout. */
function cutout(image: HTMLImageElement): Texture {
  const texture = new Texture(image);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** A soft round glow, warm gold in the middle and clear at the edge. */
function glowTexture(): CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, 'rgba(255, 214, 110, 1)');
  fill.addColorStop(0.5, 'rgba(255, 190, 70, 0.45)');
  fill.addColorStop(1, 'rgba(255, 170, 40, 0)');
  g.fillStyle = fill;
  g.fillRect(0, 0, 64, 64);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The rabbit, hidden until its first pose. */
export function createWorldRabbit(): WorldRabbit {
  const object = new Group();
  object.name = 'walk:rabbit';
  const model = createRabbitModel();
  model.root.visible = false;
  object.add(model.root);

  let art: {
    run: Texture;
    sit: Texture;
    sprite: Sprite;
    material: SpriteMaterial;
    glow: Sprite | null;
  } | null = null;
  /** The pose last shown: the sprite turns it for the camera just before it is drawn. */
  let shown: RabbitPose | null = null;
  let facing: 1 | -1 = 1;
  let loading = false;
  let closed = false;

  /** Mirror both pictures to face `side`, and tilt the nose with the hop. */
  function face(side: 1 | -1, pitch: number): void {
    if (!art) return;
    if (side !== facing) {
      facing = side;
      for (const texture of [art.run, art.sit]) {
        texture.repeat.x = side;
        texture.offset.x = side > 0 ? 0 : 1;
      }
    }
    // Nose up turns the picture towards its back: anticlockwise when it faces right.
    art.material.rotation = facing * pitch;
  }

  function preload(): void {
    if (loading || closed) return;
    loading = true;
    void Promise.all([loadArt2d(RABBIT_ART.run), loadArt2d(RABBIT_ART.sit)]).then(([run, sit]) => {
      if (closed || !run || !sit) return;
      const textures = { run: cutout(run), sit: cutout(sit) };
      const material = new SpriteMaterial({
        map: textures.sit,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      });
      const sprite = new Sprite(material);
      sprite.name = 'walk:rabbit-cutout';
      sprite.center.set(0.5, FEET_UP);
      sprite.visible = false;
      sprite.onBeforeRender = (_renderer, _scene, camera: Camera) => {
        if (!shown) return;
        const m = camera.matrixWorld.elements;
        const view = { x: m[12], z: m[14], rightX: m[0], rightZ: m[2] };
        face(spriteFacing(shown, view, facing), shown.pitch);
      };
      object.add(sprite);
      // The glow is drawn first, behind the picture, and never hides what stands before it.
      const glowMap = glowTexture();
      let glow: Sprite | null = null;
      if (glowMap) {
        glow = new Sprite(
          new SpriteMaterial({
            map: glowMap,
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
            opacity: RABBIT_LEAD.glowOpacity,
            toneMapped: false,
          }),
        );
        glow.name = 'walk:rabbit-glow';
        glow.renderOrder = -1;
        glow.visible = false;
        object.add(glow);
      }
      art = { ...textures, sprite, material, glow };
      model.root.visible = false;
    });
  }

  return {
    object,
    get skin(): 'model' | 'art' {
      return art ? 'art' : 'model';
    },
    preload,
    show(pose: RabbitPose, groundY: number, lead = false): void {
      preload();
      shown = pose;
      if (!art) {
        poseRabbit(model, pose, groundY);
        return;
      }
      const { sprite, material, glow } = art;
      sprite.visible = pose.visible;
      if (glow) glow.visible = pose.visible && lead;
      if (!pose.visible) return;
      material.map = rabbitArtFor(pose) === 'run' ? art.run : art.sit;
      const size = RABBIT_SPRITE_M * (lead ? RABBIT_LEAD.scale : 1);
      sprite.scale.set(size / Math.sqrt(pose.squash), size * pose.squash, 1);
      sprite.position.set(pose.x, groundY + pose.lift, pose.z);
      if (glow?.visible) {
        const glowM = size * RABBIT_LEAD.glowScale;
        glow.scale.set(glowM, glowM, 1);
        // Centred on the body: the feet stand near the bottom of the picture.
        glow.position.set(pose.x, groundY + pose.lift + size * (0.5 - FEET_UP), pose.z);
      }
    },
    hide(): void {
      shown = null;
      model.root.visible = false;
      if (art) art.sprite.visible = false;
      if (art?.glow) art.glow.visible = false;
    },
    dispose(): void {
      if (closed) return;
      closed = true;
      object.removeFromParent();
      disposeRabbitModel(model);
      if (art) {
        art.material.dispose();
        if (art.glow) {
          art.glow.material.map?.dispose();
          art.glow.material.dispose();
        }
        art.run.dispose();
        art.sit.dispose();
      }
    },
  };
}
