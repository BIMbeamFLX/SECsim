/**
 * Packing set (INTRO.md chapter 2): the player's bedroom before sunrise on the day of the
 * flight, the open orange suitcase on the bed. It is the first real picture after the comic
 * office (the bridge t10 drains into it), so it is a room one could live in: woodchip walls, a
 * board floor, the window with half-drawn curtains and the blocks across the street, a bed with
 * a creased sheet and the duvet kicked to the foot, bedside lamp and charging phone, a desk
 * with the laptop still open, the clothes for the trip on the chair, a wardrobe, posters.
 * Cool light falls in through the window (the one shadow-casting light), the bedside lamp
 * answers warm. In t10 the camera pushes in from the door, in s10 it cranes up over the bed to
 * the top view of PACK! (mg2), where the game draws the things in 2D over the frozen picture,
 * into a grid that matches the case (anchors CASE_A and CASE_B). In mg2r the player sits on the
 * closed lid, tape round it, a cable end sticking out like a tail. The v1 jump cuts
 * (packingCut) stay for any other shot. Own small scene, studio stage.
 *
 * The room is procedural (packing/build.ts) and needs no asset file but the figure of mg2r;
 * without it the shot plays with the taped case alone. Everything static is baked into three
 * meshes that share one atlas texture (packing/atlas.ts), so the set stays far inside its
 * budget (packing/layout.ts PACKING_BUDGET). Frame and measures: packing/layout.ts.
 */
import {
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  Scene,
  Vector3,
} from 'three';
import type { Anchor, CinematicContext, CinematicScene } from '../engine/types';
import { createKit } from './arrival/kit';
import { type Figure, loadBuilder } from './office/figure';
import { paintAtlas } from './packing/atlas';
import { buildBedroom, type Layer } from './packing/build';
import {
  ATLAS_PX,
  BED_TOP_M,
  CASE,
  caseCorners,
  LAMP,
  LID_HEIGHT_M,
  PACKING_EXPOSURE,
  packingPose,
  ROOM,
  sitSpot,
} from './packing/layout';
import { createSitPose, type SitPose } from './packing/sit';

export {
  CASE,
  caseCorners,
  PACKING_EXPOSURE,
  type PackingPose,
  packingCut,
  packingPose,
  ROOM,
  sitSpot,
} from './packing/layout';

/** Lights of the bedroom: colour and strength (lit for PACKING_EXPOSURE). */
export const PACKING_LIGHT = {
  /** Sky through the window and what the room throws back. */
  sky: 0xc9d8f0,
  ground: 0xb9a892,
  hemi: 1.9,
  /** The low, cool daylight through the window: the one light with a shadow map. */
  window: 0xdfe8fa,
  windowStrength: 7.5,
  /** The bedside lamp. */
  lamp: 0xffd2a1,
  lampStrength: 5.5,
} as const;

/** Edge length of the shadow map of the window light per tier; 0 is none. */
export const PACKING_SHADOW_PX = { low: 0, medium: 1024, high: 2048 } as const;

/** Create the packing set. */
export function createScene(): CinematicScene {
  const scene = new Scene();
  scene.name = 'intro-packing';
  scene.background = new Color(0x15171c);
  const kit = createKit();
  const root = new Group();
  scene.add(root);
  const meshes: Partial<Record<Layer, Mesh>> = {};
  let figure: Figure | null = null;
  let sit: SitPose | null = null;
  let ctx: CinematicContext | null = null;
  let sitting = false;

  function build(context: CinematicContext): void {
    const quality = context.quality;
    const px = ATLAS_PX[quality];
    const atlas = kit.canvas(px, px, (g) => paintAtlas(g, px));
    const matte = kit.material({
      color: 0xffffff,
      map: atlas,
      vertexColors: true,
      roughness: 0.94,
      side: DoubleSide,
    });
    const satin = kit.material({ color: 0xffffff, map: atlas, vertexColors: true, roughness: 0.55 });
    const glow = kit.track(
      new MeshBasicMaterial({ color: 0xffffff, map: atlas, vertexColors: true, side: DoubleSide }),
    );
    const materials: Record<Layer, Material> = {
      matte,
      satin,
      glow,
      lid: satin,
      tape: matte,
      items0: satin,
      items1: satin,
    };
    const room = buildBedroom(quality);
    for (const [layer, geometry] of Object.entries(room.layers) as [Layer, typeof room.layers.matte][]) {
      if (!geometry) continue;
      const mesh = kit.mesh(root, geometry, materials[layer]);
      mesh.name = `bedroom-${layer}`;
      if (layer === 'glow') {
        mesh.castShadow = false;
        mesh.receiveShadow = false;
      }
      meshes[layer] = mesh;
    }
    // The lid turns on its hinge, the far top edge of the shell.
    meshes.lid?.position.set(CASE.x, BED_TOP_M + CASE.height, CASE.z - CASE.depth / 2);

    // Lit like the game's world, with the same tone curve: a sky-and-ground fill, one light
    // with shadows (here the cool daylight through the window, 29 degrees up, falling across
    // the bed onto the rug), and the bedside lamp as a small warm light without a shadow map.
    const light = PACKING_LIGHT;
    const hemi = new HemisphereLight(light.sky, light.ground, light.hemi);
    const sun = new DirectionalLight(light.window, light.windowStrength);
    const { window: win, backZ } = ROOM;
    const aim = new Vector3(0.45, BED_TOP_M, 0.5);
    sun.target.position.copy(aim);
    sun.position.set(aim.x - 2.0, aim.y + 4.5, aim.z - 7.8);
    const shadowPx = PACKING_SHADOW_PX[quality];
    if (shadowPx > 0) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(shadowPx, shadowPx);
      sun.shadow.camera.left = -3.4;
      sun.shadow.camera.right = 3.4;
      sun.shadow.camera.top = 3.4;
      sun.shadow.camera.bottom = -3.4;
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 18;
      sun.shadow.bias = -0.0008;
      sun.shadow.normalBias = 0.025;
      sun.shadow.radius = 3;
    }
    const lamp = new PointLight(light.lamp, light.lampStrength, 4.5, 2);
    lamp.position.set(LAMP.x + 0.04, LAMP.y + 0.02, LAMP.z);
    // The sky seen from inside: a weak cool fill from the window, so the wall round it is not flat.
    const fill = new DirectionalLight(light.sky, 0.5);
    fill.position.set((win.x0 + win.x1) / 2, 1.8, backZ);
    fill.target.position.set(0.6, 0.6, 2.4);
    scene.add(hemi, sun, sun.target, lamp, fill, fill.target);
  }

  function pose(shotId: string, t: number): void {
    const look = packingPose(shotId, t);
    if (meshes.lid) meshes.lid.rotation.x = -look.lid;
    if (meshes.items0) meshes.items0.visible = look.items >= 0;
    if (meshes.items1) meshes.items1.visible = look.items >= 1;
    if (figure) figure.object.visible = look.sitting;
    if (meshes.tape) meshes.tape.visible = look.taped;
    sitting = look.sitting;
  }

  return {
    id: 'packing',
    camera: null,
    scene,
    exposure: PACKING_EXPOSURE,
    async init(context: CinematicContext): Promise<void> {
      ctx = context;
      build(context);
      pose('s10', 0);
      try {
        figure = await loadBuilder(context.assetBaseUrl, true);
        // On the front edge of the closed lid, facing the room: thighs over the edge, the
        // lower legs down in front of the case (not through its lid).
        const top = BED_TOP_M + CASE.height + LID_HEIGHT_M;
        const seat = sitSpot();
        figure.object.position.set(seat.x, top - figure.hipHeightM + 0.02, seat.z);
        figure.object.rotation.y = seat.yaw;
        figure.object.visible = false;
        root.add(figure.object);
        sit = createSitPose(figure, context.reducedMotion);
      } catch {
        // No figure file (a fresh clone): the taped case plays the result alone.
        figure = null;
        sit = null;
      }
    },
    update(timeS: number, dt: number): void {
      if (!ctx) return;
      const { shot, localS } = ctx.locate(timeS);
      if (shot.scene !== 'packing') return;
      pose(shot.id, localS);
      if (figure && sitting) {
        figure.update(dt);
        sit?.update(timeS);
      }
    },
    anchor(id: string): Anchor | null {
      const { a, b } = caseCorners();
      if (id === 'CASE_A') return { position: new Vector3(...a), radiusM: 0.01 };
      if (id === 'CASE_B') return { position: new Vector3(...b), radiusM: 0.01 };
      if (id === 'PLAYER' && figure?.object.visible) {
        const head = figure.model.joints.head?.getWorldPosition(new Vector3());
        return head ? { position: head, radiusM: 0.13, face: true } : null;
      }
      return null;
    },
    faces: (): readonly string[] => ['PLAYER'],
    dispose(): void {
      figure?.dispose();
      figure = null;
      sit = null;
      scene.clear();
      kit.dispose();
      for (const key of Object.keys(meshes) as Layer[]) delete meshes[key];
      ctx = null;
    },
  };
}
