import type RAPIER from '@dimforge/rapier3d-compat';
import { Group, type Mesh, type Object3D, type Scene } from 'three';
import { CONFIG } from '../config';
import type { PhysicsWorld } from '../physics/world';
import {
  type CharacterAvatar,
  type CharacterAvatarOptions,
  createCharacterAvatar,
} from '../player/avatar';
import { turnTowards, wrapAngle } from '../player/avatar/locomotion';
import { fitNapfather } from './napfather';
import { loadCharacterModel } from '../player/avatar/model';
import { AVATAR } from '../player/avatar/settings';
import { cullLod } from '../render/distanceCull';
import { currentDetailTier } from '../render/screenLod';
import { SCOOTER_NODES } from '../vehicles/model';
import { createRiderRig, type RiderRig } from '../vehicles/rider';
import { greetChef, poseChef, releaseChef, restoreChef } from './chef';
import { NPC, NPCS } from './data';
import type { AnchorLayer, AnchorTag } from '../ui/anchors';
import { createTextSprite, type TextSprite } from './label';
import { participantPortrait } from './participantPortraits';
import { approachPose, type SeatArrival } from './seatArrival';
import type { SeatPose } from './seatPose';
import {
  aheadOf,
  type Seat,
  seatSurfaceY,
  SIT,
  type SitMode,
  sitMode,
  splitLook,
  yawTo,
} from './sit';
import { SEAT_TAILS } from './tails.data';
import {
  createDialog,
  type Dialog,
  type GroundPoint,
  headYawFor,
  lookTarget,
  nameOpacity,
  type NpcDef,
  resolveNpcPosition,
} from './logic';

/** Position of an NPC for the debug API. */
export interface NpcInfo {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Horizontal distance to the player, metres. */
  distance: number;
  /** True once the model is shown. */
  loaded: boolean;
  /** False while the story hides the figure (e.g. Gigi in the trailer). */
  visible: boolean;
  facing?: number;
  /** Line currently in the speech bubble, or null. */
  line: string | null;
  /**
   * Id of the seat the figure takes, or null. While seated, x, z and facing are the seat's
   * middle and yaw, also while a figure that cannot sit stands at the seat's stand spot.
   */
  seat: string | null;
}

/** A seated NPC, as seated() tells it. */
export interface SeatedInfo {
  /** Id of the seat. */
  seat: string;
  mode: SitMode;
  /** True while the rig loads: the figure stands at the stand spot until it can sit. */
  waiting: boolean;
  /** Seat surface, world height, metres. */
  surfaceY: number;
  /** Floor under the middle of the seat, world height, metres; the root's height. */
  floorY: number;
  /** Mean slope of the thighs, radians: positive drops to the knees; 0 unless it sits. */
  thighRad: number;
  /** False if a foot hangs above the floor; true unless the figure sits. */
  grounded: boolean;
}

/** What the NPC system needs from the game. */
export interface NpcSystemOptions {
  scene: Scene;
  physics: PhysicsWorld;
  /** Element the talk hint is added to. */
  hudContainer: HTMLElement;
  heightAt(x: number, z: number): number;
  /** Arrival point of a location number, as used by teleport; null if unknown. */
  arrivalOf(placeNr: number): GroundPoint | null;
  /** Nearest free ground outside buildings; null if none. */
  nearestFree(x: number, z: number): GroundPoint | null;
  /** Asset base URL; NpcDef.model is a path below it. */
  baseUrl?: string;
  /** NPC list; default NPCS. */
  defs?: readonly NpcDef[];
  /** Called once per NPC whose model cannot be loaded. */
  onError?: (message: string) => void;
  /** True while world-space name tags should be hidden, e.g. with the HUD off. */
  labelsHidden?: () => boolean;
  /**
   * The HUD's screen anchors: speech bubbles are 2D tags there, never hidden by a building
   * (Felix, 2026-12-11). Without it (node tests) a line is only kept, not drawn.
   */
  anchors?: AnchorLayer;
  /** False: draw no talk hint; the game shows hint() in its own prompt line. Default true. */
  ownHint?: boolean;
  /** False while the talk key must do nothing, e.g. while a story beat plays. Default true. */
  canTalk?: () => boolean;
  /** A T conversation opened a line. */
  onLine?(speaker: string): void;
  /** Own dialog for an NPC (e.g. FLX600's quips); null keeps the lines of its definition. */
  dialogFor?: (def: NpcDef) => Dialog | null;
  /** Replaces the figure factory, for tests. */
  createFigure?: (options: CharacterAvatarOptions) => CharacterAvatar;
}

/** Where a riding NPC is this frame (NpcSystem.ride). */
export interface RidePose {
  /** Ground under the vehicle, metres. */
  x: number;
  y: number;
  z: number;
  /** Heading, radians, 0 looks +z. */
  yaw: number;
  /** Lean of the vehicle, radians; positive leans to the right of travel. Default 0. */
  lean?: number;
  /** The figure's lean into the bar, radians (a kick's KICK.stance.leanRad). Default 0. */
  bodyRad?: number;
  /** False keeps the figure's shadow off (only the nearest riders cast one). Default true. */
  shadow?: boolean;
}

/** All NPCs of the world: figures, colliders, name tags and dialogs. */
export interface NpcSystem {
  /** Advance animation, looking and the talk hint for the player position. */
  update(dt: number, player: GroundPoint): void;
  /** Talk to the nearest NPC in range, as the talk key does; returns the line shown. */
  talk(): string | null;
  gesture?(speaker: string): void;
  /** Talk hint for the NPC in range, e.g. "T: talk to Jin"; null if none. */
  hint(): string | null;
  /** True while a speech bubble shows over a figure (the music ducks under it). */
  speaking(): boolean;
  list(): NpcInfo[];
  /** Hide an NPC (figure, collider, talk) or show it again; false if the id is unknown. */
  setHidden(id: string, hidden: boolean): boolean;
  /**
   * Move an NPC to the nearest free ground at (x, z), resting towards facing (radians, 0 looks
   * +z) if given; false if the id is unknown or no free ground exists.
   */
  moveTo(id: string, x: number, z: number, facing?: number): boolean;
  /** Move an NPC back to the place of its definition; false if the id is unknown. */
  home(id: string): boolean;
  /**
   * Seat an NPC (npc/sit.ts): a rig with legs sits on the seat and holds a seated pose, its
   * head turned towards the seat's look target; a floating body hovers at seat height, a short
   * one perches on the surface, any other figure stands at the seat's stand spot. moveTo and
   * home stand it up first. False if the id is unknown.
   */
  sit(id: string, seat: Seat, arrival?: SeatArrival): boolean;
  /** Stand a seated NPC up at its seat's stand spot; false if unknown or not seated. */
  stand(id: string): boolean;
  /** The seat an NPC takes and how, or null if it is not seated (or unknown). */
  seated(id: string): SeatedInfo | null;
  /** Replace an NPC's lines: the dialog starts over, the bubble closes; false if unknown. */
  setLines(id: string, lines: readonly string[]): boolean; // talks hook
  /**
   * Put an NPC on a vehicle and move it there; call it every frame the vehicle moves. The root
   * goes straight to the pose, without a search for free ground and without a dialog reset. The
   * vehicle (the caller's object with the SCOOTER_NODES, e.g. a rental kick) hangs under the
   * root, turned and leaned; the figure stands on its seat node in the 'kick' stance, its hands on
   * the grips (vehicles/rider.ts). The collider is off while it rides, and nobody talks to a
   * rider. moveTo, home and sit take it off first. False if unknown or hidden.
   */
  ride(id: string, vehicle: Object3D, pose: RidePose): boolean;
  /**
   * Take an NPC off its vehicle where it is, standing on the ground, its collider back; the
   * vehicle leaves the root and stays the caller's. False if unknown or not riding.
   */
  dismount(id: string): boolean;
  dispose(): void;
}

/** A speech bubble: the line shown, its 2D tag in the HUD, its height over the root (metres). */
interface Bubble {
  line: string | null;
  tag: AnchorTag | null;
  atM: number;
  /** The point over the head, moved each frame (no new object per frame). */
  point: { x: number; y: number; z: number };
}

/** A bubble farther than this from the camera hides, metres; talking happens much closer. */
const BUBBLE_RANGE_M = 40;

interface Npc {
  def: NpcDef;
  x: number;
  y: number;
  z: number;
  root: Group;
  figure: CharacterAvatar;
  collider: RAPIER.Collider;
  /** Around the lower legs of a seated figure; enabled only while it sits (legsOn). */
  legs: RAPIER.Collider;
  legsOn: boolean;
  nameTag: TextSprite;
  bubble: Bubble;
  dialog: Dialog;
  /** Top of the figure above the ground, metres: body height plus hover. */
  height: number;
  /** Float height of a body without legs, metres; 0 stands on the ground. */
  hover: number;
  /** Rest facing, radians; starts as def.facing, moveTo can change it. */
  facing: number;
  home: GroundPoint;
  yaw: number;
  headYaw: number;
  distance: number;
  hidden: boolean;
  /** The seat it takes, or null. */
  seated: Taken | null;
  /** The vehicle it rides (ride), or null on foot. */
  riding: Riding | null;
}

/** An NPC on a vehicle: the vehicle under its root, its limbs held on the grips and the deck. */
interface Riding {
  vehicle: Object3D;
  rig: RiderRig;
  /** Whether the figure casts its shadow, as asked and as applied. */
  shadow: boolean;
  shadowShown: boolean | null;
  /** Whether the model had loaded when the shadow was applied: it may arrive while riding. */
  shadowLoaded: boolean;
  /** Meshes whose shadow the ride switched off. */
  shadowless: Set<Mesh>;
  /** Puts back the figure's own detail levels (riderScreenPx), or null. */
  ownDetail: (() => void) | null;
}

/**
 * A rider farther than this from the camera draws its simple level, metres: three riders at
 * full detail are the Walk's largest load (TECH-WALK section 7).
 */
export const RIDER_FULL_DETAIL_M = 6;

/**
 * The screen size a rider's figure picks its level by (player/avatar.ts): its own within
 * RIDER_FULL_DETAIL_M of the camera, beyond at most one between the simple and the distant
 * thresholds of the tier, so the simple level shows and the distant one only as far off.
 */
export function riderScreenPx(px: number, distanceM: number): number {
  if (distanceM <= RIDER_FULL_DETAIL_M) return px;
  const simpleBelow = AVATAR.simple.belowPx[currentDetailTier()];
  return Math.min(px, Math.sqrt(simpleBelow * AVATAR.distant.belowPx));
}

/** A seat an NPC takes. */
interface Taken {
  seat: Seat;
  /** Reserved now, approached once the player reaches the courtyard. */
  arrival?: { path: SeatArrival; elapsed: number; target?: { x: number; z: number; yaw: number } };
  mode: SitMode;
  waiting: boolean;
  surfaceY: number;
  /** Height of the root: the floor under the middle of the seat, or the surface. */
  floorY: number;
  pose: SeatPose | null;
  /** Head turn towards the look target, radians. */
  headRad: number;
}

const NAME_STYLE = {
  lineHeightM: 0.085,
  color: '#ffffff',
  background: 'rgb(8 14 24 / 70%)',
  maxChars: 24,
};

const loadSandwich: typeof loadCharacterModel = async (...args) => {
  const model = await loadCharacterModel(...args);
  const face = fitNapfather(model.scene);
  if (!face) return model;
  return { ...model, dispose() {
    face.removeFromParent();
    face.geometry.dispose();
    face.material.dispose();
    model.dispose();
  } };
};

/** Create every NPC that can be placed; models load in the background. */
export function createNpcSystem(options: NpcSystemOptions): NpcSystem {
  const { scene, physics, hudContainer } = options;
  const baseUrl = options.baseUrl ?? './';
  const npcs: Npc[] = [];
  const player: GroundPoint = { x: Number.NaN, z: Number.NaN };
  let clockS = 0;

  const hint = document.createElement('div');
  hint.className = 'hud-panel';
  hint.style.cssText = 'left:50%;bottom:72px;transform:translateX(-50%);display:none';
  if (options.ownHint !== false) hudContainer.append(hint);
  let hintText = '';

  for (const def of options.defs ?? NPCS) {
    const point = resolveNpcPosition(def, options.arrivalOf, options.nearestFree);
    if (!point) continue;
    const hover = def.hoverM ?? 0;
    const body = def.heightM ?? CONFIG.player.heightM;
    const height = body + hover;
    const y = options.heightAt(point.x, point.z);
    const root = new Group();
    root.name = `npc:${def.id}`;
    root.position.set(point.x, y, point.z);
    const figure = (options.createFigure ?? createCharacterAvatar)({
      name: def.id,
      storyActor: true,
      url: `${baseUrl}${def.model}`,
      heightM: body,
      tint: def.tint,
      depthFixes: def.depthFixes,
      onError: options.onError,
      ...(def.id === 'sandwich' ? { load: loadSandwich } : {}),
      // No model file (NpcDef.model ''): nothing loads or fails; the cutout stays, ready pends.
      ...(def.model ? {} : { load: () => new Promise<never>(() => {}) }),
    });
    // "avatar" stays unique to the player figure, also while it hangs on a vehicle seat.
    figure.object.name = `npc-figure:${def.id}`;
    figure.object.rotation.y = def.facing + (def.modelYawRad ?? 0);
    figure.object.position.y = hover;
    root.add(figure.object);
    const nameTag = createTextSprite(def.name, NAME_STYLE, participantPortrait(def.id));
    nameTag.sprite.position.y = height + NPC.nameGapM;
    const bubble: Bubble = {
      line: null,
      tag: options.anchors?.tag('anchor-say', { maxM: BUBBLE_RANGE_M }) ?? null,
      atM: nameTag.sprite.position.y + nameTag.sprite.scale.y + 0.06,
      point: { x: 0, y: 0, z: 0 },
    };
    root.add(nameTag.sprite);
    scene.add(root);
    const half = Math.max(height / 2 - NPC.colliderRadiusM, 0.01);
    const capsule = (): RAPIER.Collider =>
      physics.world.createCollider(
        physics.rapier.ColliderDesc.capsule(half, NPC.colliderRadiusM).setTranslation(
          point.x,
          y + height / 2,
          point.z,
        ),
      );
    const collider = capsule();
    const legs = capsule();
    legs.setEnabled(false);
    npcs.push({
      def,
      x: point.x,
      y,
      z: point.z,
      root,
      figure,
      collider,
      legs,
      legsOn: false,
      nameTag,
      bubble,
      dialog: options.dialogFor?.(def) ?? createDialog(def.lines),
      height,
      hover,
      facing: def.facing,
      home: { x: point.x, z: point.z },
      yaw: def.facing,
      headYaw: 0,
      distance: Infinity,
      hidden: false,
      seated: null,
      riding: null,
    });
  }

  /** Fit a capsule around a body from bottomY to topY (world heights) standing at (x, z). */
  function fitCollider(
    collider: RAPIER.Collider,
    x: number,
    z: number,
    bottomY: number,
    topY: number,
  ): void {
    const radius = NPC.colliderRadiusM;
    const height = Math.max(topY - bottomY, 2 * radius + 0.02);
    collider.setHalfHeight(Math.max(height / 2 - radius, 0.01));
    collider.setTranslation({ x, y: bottomY + height / 2, z });
  }

  /**
   * Fit the legs collider between knees and toes while the NPC sits on a seat, from the floor up
   * to the top of the figure: the player would step and climb onto one only knee-high. Switch
   * it off otherwise (taken null or another mode).
   */
  function fitLegs(npc: Npc, taken: Taken | null): void {
    const pose = taken?.mode === 'sit' ? taken.pose : null;
    npc.legsOn = !!taken && !!pose?.seated;
    if (taken && pose && npc.legsOn) {
      const { seat } = taken;
      const at = aheadOf(seat, seat.yaw, (pose.shins.fromM + pose.shins.toM) / 2);
      const floorY = options.heightAt(at.x, at.z) + (seat.floorM ?? 0);
      fitCollider(npc.legs, at.x, at.z, floorY, taken.floorY + pose.topM);
    }
    npc.legs.setEnabled(npc.legsOn && !npc.hidden && !taken?.arrival);
  }

  /** Put the name tag and the bubble over a figure whose top is topM above its root. */
  function fitLabels(npc: Npc, topM: number): void {
    npc.nameTag.sprite.position.y = topM + NPC.nameGapM;
    npc.bubble.atM = npc.nameTag.sprite.position.y + npc.nameTag.sprite.scale.y + 0.06;
  }

  /** Move the root to (x, y, z) and turn the figure to yaw. */
  function setRoot(npc: Npc, x: number, y: number, z: number, yaw: number): void {
    npc.x = x;
    npc.y = y;
    npc.z = z;
    npc.root.position.set(x, y, z);
    npc.yaw = yaw;
    npc.figure.object.rotation.y = yaw + (npc.def.modelYawRad ?? 0);
  }

  /** Take the NPC's seat as its body allows; again once a loading rig is known. */
  function takeSeat(npc: Npc, taken: Taken, blend = false): void {
    const { seat } = taken;
    const body = npc.def.heightM ?? CONFIG.player.heightM;
    const state = npc.figure.info();
    const legs = state.failed ? false : state.loaded ? true : null;
    let mode = sitMode({ heightM: body, hoverM: npc.def.hoverM }, legs);
    taken.surfaceY = seatSurfaceY(seat, options.heightAt);
    taken.pose = null;
    taken.headRad = 0;
    taken.waiting = mode === 'stand' && legs === null;
    npc.figure.object.position.y = 0;
    if (mode === 'sit') {
      const floorM = seat.floorM ?? 0;
      const rootY = options.heightAt(seat.x, seat.z) + floorM;
      setRoot(npc, seat.x, rootY, seat.z, seat.yaw);
      npc.root.updateMatrixWorld(true);
      const sin = Math.sin(seat.yaw);
      const cos = Math.cos(seat.yaw);
      const look = splitLook(seat.yaw, yawTo(seat, seat.look));
      taken.pose = npc.figure.sit({
        seatY: taken.surfaceY - rootY,
        edgeM: seat.edgeM,
        heightM: body,
        floorAt: (x, z) =>
          options.heightAt(seat.x + x * cos + z * sin, seat.z - x * sin + z * cos) + floorM - rootY,
        trunkRad: look.trunkRad,
        seatRad: wrapAngle((seat.frontYaw ?? seat.yaw) - seat.yaw),
        table: seat.table,
        tail: SEAT_TAILS[npc.def.id],
      }, blend);
      if (taken.pose) {
        taken.floorY = rootY;
        taken.headRad = look.headRad;
        fitCollider(npc.collider, seat.x, seat.z, taken.surfaceY, rootY + taken.pose.topM);
        fitLabels(npc, taken.pose.topM);
      } else mode = 'stand';
    }
    if (mode === 'perch' || mode === 'hover') {
      const at = aheadOf(seat, seat.yaw, seat.table ? -SIT.bodyBackM : 0);
      const lift = mode === 'hover' ? SIT.hoverGapM : 0;
      npc.figure.sit(null);
      setRoot(npc, at.x, taken.surfaceY, at.z, mode === 'hover' ? yawTo(at, seat.look) : seat.yaw);
      npc.figure.object.position.y = lift;
      taken.floorY = taken.surfaceY;
      fitCollider(npc.collider, at.x, at.z, taken.surfaceY + lift, taken.surfaceY + lift + body);
      fitLabels(npc, lift + body);
    }
    if (mode === 'stand') {
      npc.figure.sit(null);
      const y = options.heightAt(seat.stand.x, seat.stand.z);
      setRoot(npc, seat.stand.x, y, seat.stand.z, yawTo(seat.stand, seat.look));
      npc.figure.object.position.y = npc.hover;
      taken.floorY = y;
      fitCollider(npc.collider, seat.stand.x, seat.stand.z, y, y + npc.height);
      fitLabels(npc, npc.height);
    }
    taken.mode = mode;
    fitLegs(npc, taken);
  }

  /** The benches have their own solids. Keep the aisle free while the cast walks in.
   * Activate the seated capsule only after the body has settled on the bench. */
  function approach(npc: Npc, taken: Taken, dt: number, at: GroundPoint, bob: number): boolean {
    const walk = taken.arrival;
    if (!walk) return false;
    const { path } = walk;
    if (walk.elapsed > 0 || Math.hypot(at.x - path.trigger.x, at.z - path.trigger.z) <= path.rangeM) {
      walk.elapsed += dt;
    }
    const pose = approachPose(taken.seat, path, walk.elapsed);
    const { figure } = npc;
    if (pose.sitS < 0) {
      const y = options.heightAt(pose.x, pose.z) + (taken.seat.floorM ?? 0);
      setRoot(npc, pose.x, y, pose.z, pose.yaw);
      figure.object.position.y = npc.hover ? npc.hover + bob : 0;
      figure.setHeadYaw(0);
      figure.tick(dt, pose.speed);
      return true;
    }
    if (!walk.target) {
      takeSeat(npc, taken, true);
      // Keep the actual seat offset and final heading, including table clearance for small bodies.
      walk.target = { x: npc.x, z: npc.z, yaw: npc.yaw };
    }
    const t = pose.settle;
    const seat = taken.seat;
    const startY = options.heightAt(seat.stand.x, seat.stand.z) + (seat.floorM ?? 0);
    const dest = walk.target;
    const arc = Math.sin(t * Math.PI);
    const lift = taken.mode === 'perch' ? 0.39 * arc : 0;
    setRoot(npc,
      seat.stand.x + (dest.x - seat.stand.x) * t,
      startY + (taken.floorY - startY) * t + lift,
      seat.stand.z + (dest.z - seat.stand.z) * t,
      seat.yaw + wrapAngle(dest.yaw - seat.yaw) * t,
    );
    if (taken.mode === 'hover') {
      figure.object.position.y = npc.hover + (SIT.hoverGapM - npc.hover) * t + bob + 0.1 * arc;
    }
    if (t === 1) {
      taken.arrival = undefined;
      npc.collider.setEnabled(!npc.hidden);
      npc.legs.setEnabled(npc.legsOn && !npc.hidden);
      return false;
    }
    npc.headYaw = taken.headRad * t;
    figure.setHeadYaw(npc.headYaw);
    figure.tick(dt);
    return true;
  }

  /** Stand a seated NPC up in place: standing pose, labels and hover back to standing. */
  function leaveSeat(npc: Npc): Seat | null {
    const seat = npc.seated?.seat ?? null;
    if (!seat) return null;
    npc.seated = null;
    npc.collider.setEnabled(!npc.hidden);
    npc.figure.sit(null);
    npc.figure.object.position.y = npc.hover;
    fitLabels(npc, npc.height);
    fitLegs(npc, null);
    return seat;
  }

  function place(npc: Npc, x: number, z: number, facing?: number): boolean {
    const point = options.nearestFree(x, z);
    if (!point) return false;
    npc.x = point.x;
    npc.z = point.z;
    npc.y = options.heightAt(point.x, point.z);
    npc.root.position.set(npc.x, npc.y, npc.z);
    fitCollider(npc.collider, npc.x, npc.z, npc.y, npc.y + npc.height);
    if (facing !== undefined && Number.isFinite(facing)) {
      npc.facing = facing;
      npc.yaw = facing;
      npc.figure.object.rotation.y = facing + (npc.def.modelYawRad ?? 0);
    }
    npc.dialog.reset();
    showLine(npc, null);
    return true;
  }

  /** Stand an NPC at a seat's stand spot, facing the look target, even without free ground. */
  function standAt(npc: Npc, seat: Seat): void {
    const facing = yawTo(seat.stand, seat.look);
    if (place(npc, seat.stand.x, seat.stand.z, facing)) return;
    const y = options.heightAt(seat.stand.x, seat.stand.z);
    setRoot(npc, seat.stand.x, y, seat.stand.z, facing);
    npc.facing = facing;
    fitCollider(npc.collider, npc.x, npc.z, y, y + npc.height);
  }

  /** Stand a seated NPC up, then move it; a failed move leaves it at the seat's stand spot. */
  function standThenPlace(npc: Npc, x: number, z: number, facing?: number): boolean {
    endRide(npc);
    const seat = leaveSeat(npc);
    if (place(npc, x, z, facing)) return true;
    if (seat) standAt(npc, seat);
    return false;
  }

  /** Put the figure on the vehicle's seat node in the kick stance; its collider goes off. */
  function startRide(npc: Npc, vehicle: Object3D): Riding {
    leaveSeat(npc);
    vehicle.rotation.order = 'YXZ';
    npc.root.add(vehicle);
    (vehicle.getObjectByName(SCOOTER_NODES.seat) ?? vehicle).add(npc.figure.object);
    npc.figure.object.position.set(0, 0, 0);
    npc.figure.setPose('kick', true);
    npc.headYaw = 0;
    npc.figure.setHeadYaw(0);
    npc.collider.setEnabled(false);
    npc.legs.setEnabled(false);
    const lod = cullLod(npc.figure.object);
    const own = lod?.onScreenSize ?? null;
    if (lod && own) {
      lod.onScreenSize = (px, distanceM) => own(riderScreenPx(px, distanceM), distanceM);
    }
    const riding: Riding = {
      vehicle,
      rig: createRiderRig(npc.figure.object),
      shadow: true,
      shadowShown: null,
      shadowLoaded: false,
      shadowless: new Set(),
      ownDetail:
        lod && own
          ? () => {
              lod.onScreenSize = own;
            }
          : null,
    };
    npc.riding = riding;
    return riding;
  }

  /** Switch the figure's shadow as the ride asks; again once its model has loaded. */
  function fitShadow(npc: Npc, riding: Riding): void {
    const loaded = npc.figure.info().loaded;
    if (riding.shadowShown === riding.shadow && riding.shadowLoaded === loaded) return;
    riding.shadowShown = riding.shadow;
    riding.shadowLoaded = loaded;
    if (riding.shadow) {
      for (const mesh of riding.shadowless) mesh.castShadow = true;
      riding.shadowless.clear();
      return;
    }
    npc.figure.object.traverse((node) => {
      const mesh = node as Mesh;
      if (!mesh.isMesh || !mesh.castShadow) return;
      mesh.castShadow = false;
      riding.shadowless.add(mesh);
    });
  }

  /** Take the figure off its vehicle where it stands; false if it does not ride. */
  function endRide(npc: Npc): boolean {
    const riding = npc.riding;
    if (!riding) return false;
    npc.riding = null;
    riding.rig.restore();
    riding.ownDetail?.();
    for (const mesh of riding.shadowless) mesh.castShadow = true;
    riding.vehicle.removeFromParent();
    npc.root.add(npc.figure.object);
    npc.figure.object.position.set(0, npc.hover, 0);
    npc.figure.object.rotation.set(0, 0, 0);
    npc.figure.setPose('stand', true);
    npc.facing = npc.yaw;
    setRoot(npc, npc.x, npc.y, npc.z, npc.yaw);
    fitLabels(npc, npc.height);
    fitCollider(npc.collider, npc.x, npc.z, npc.y, npc.y + npc.height);
    npc.collider.setEnabled(!npc.hidden);
    return true;
  }

  function showLine(npc: Npc, line: string | null): void {
    npc.bubble.line = line;
    if (line !== null && npc.bubble.tag) npc.bubble.tag.body.textContent = line;
    if (line === null) npc.bubble.tag?.set(null);
  }

  function nearestInRange(): Npc | null {
    let best: Npc | null = null;
    for (const npc of npcs) {
      // T skips the draft-only dialog, including its hint. E handles the Riga recording.
      if (npc.riding || npc.seated?.arrival || npc.def.id === 'gigi') continue;
      if (npc.distance < NPC.ranges.talkM && (!best || npc.distance < best.distance)) best = npc;
    }
    return best;
  }

  let orbT = Infinity;
  function gesture(speaker: string): void {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = speaker === 'ZÉ' ? 'ze' : speaker.toLowerCase();
    if (!['franchovy', 'ze', 'brainorb', 'shadrach', 'bitblitboi', 'sandwich'].includes(id)) return;
    const npc = npcs.find((entry) => entry.def.id === id);
    if (!npc || npc.hidden || npc.riding || npc.seated) return;
    if (id === 'ze') {
      greetChef(npc.figure.object);
      return;
    }
    if (id === 'brainorb') orbT = 0;
    else npc.figure.gesture?.();
  }

  function talk(): string | null {
    const npc = nearestInRange();
    if (!npc) return null;
    const line = npc.dialog.next();
    showLine(npc, line);
    if (line) {
      options.onLine?.(npc.def.id);
      gesture(npc.def.id);
    }
    return line;
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== NPC.talkKey || event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (options.canTalk && !options.canTalk()) return;
    talk();
  };
  window.addEventListener('keydown', onKeyDown);

  return {
    gesture,
    speaking(): boolean {
      return npcs.some((npc) => !npc.hidden && npc.bubble.line !== null);
    },
    update(dt: number, at: GroundPoint): void {
      player.x = at.x;
      player.z = at.z;
      clockS += dt;
      orbT += dt;
      const bob = Math.sin((clockS * 2 * Math.PI) / NPC.bobPeriodS) * NPC.bobM;
      const ease = 1 - Math.exp(-NPC.headTurnRate * dt);
      for (const npc of npcs) {
        npc.distance = npc.hidden ? Infinity : Math.hypot(at.x - npc.x, at.z - npc.z);
        if (npc.hidden) continue;
        const taken = npc.seated;
        const arriving = taken && approach(npc, taken, dt, at, bob);
        if (taken?.waiting && !arriving) {
          const state = npc.figure.info();
          if (state.loaded || state.failed) takeSeat(npc, taken);
        }
        const riding = npc.riding;
        if (riding) {
          // The rig holds last frame's limbs: give the animation its own values, then reach.
          riding.rig.restore();
          npc.figure.tick(dt);
          npc.root.updateMatrixWorld(true);
          riding.rig.apply(riding.vehicle);
          fitShadow(npc, riding);
        } else if (arriving) {
          npc.distance = Math.hypot(at.x - npc.x, at.z - npc.z);
        } else if (taken && taken.mode !== 'stand') {
          // Seated: the body holds the seat's yaw, the head turns to the look target.
          npc.headYaw += (taken.headRad - npc.headYaw) * ease;
          npc.figure.setHeadYaw(npc.headYaw);
          npc.figure.tick(dt);
          if (taken.mode === 'hover') npc.figure.object.position.y = SIT.hoverGapM + bob;
        } else {
          const rest = taken ? yawTo(npc, taken.seat.look) : npc.facing;
          const target = lookTarget(rest, npc, at, NPC.ranges.noticeM);
          const grilling = npc.def.id === 'ze';
          npc.yaw = grilling ? rest : turnTowards(npc.yaw, target, NPC.bodyTurnRate, dt);
          const wantedHead = headYawFor(npc.yaw, target, NPC.headYawMaxRad);
          npc.headYaw += (wantedHead - npc.headYaw) * ease;
          npc.figure.object.rotation.y = npc.yaw + (npc.def.modelYawRad ?? 0);
          npc.figure.setHeadYaw(npc.headYaw);
          if (grilling) restoreChef(npc.figure.object);
          npc.figure.tick(dt);
          if (grilling) poseChef(npc.figure.object, dt, at);
          if (npc.hover > 0) {
            const bounce = npc.def.id === 'brainorb' && orbT < 0.9
              ? 0.14 * Math.sin(Math.PI * orbT / 0.9) ** 2 : 0;
            npc.figure.object.position.y = npc.hover + bob + bounce;
          }
        }
        const opacity = nameOpacity(npc.distance, NPC.ranges.nameNearM, NPC.ranges.nameFarM);
        npc.nameTag.sprite.visible = opacity > 0 && !options.labelsHidden?.();
        npc.nameTag.sprite.material.opacity = opacity;
        if (npc.distance >= NPC.ranges.talkM && npc.dialog.current !== null) {
          npc.dialog.reset();
          showLine(npc, null);
        }
      }
      // The bubbles: over the head of whoever speaks, wherever the root went (a ride moves it).
      for (const npc of npcs) {
        const { tag, line, atM, point } = npc.bubble;
        if (!tag) continue;
        const at = npc.root.position;
        point.x = at.x;
        point.y = at.y + atM;
        point.z = at.z;
        tag.set(line !== null && !npc.hidden ? point : null);
      }
      const near = nearestInRange();
      const text = near ? `${NPC.talkKeyLabel}: talk to ${near.def.name}` : '';
      if (text !== hintText) {
        hintText = text;
        hint.textContent = text;
        hint.style.display = text === '' ? 'none' : '';
      }
    },
    talk,
    hint: () => (hintText === '' ? null : hintText),
    setHidden(id: string, hidden: boolean): boolean {
      const npc = npcs.find((item) => item.def.id === id);
      if (!npc) return false;
      npc.hidden = hidden;
      npc.root.visible = !hidden;
      npc.collider.setEnabled(!hidden && !npc.riding && !npc.seated?.arrival);
      npc.legs.setEnabled(npc.legsOn && !hidden && !npc.seated?.arrival);
      if (hidden) showLine(npc, null);
      return true;
    },
    moveTo(id: string, x: number, z: number, facing?: number): boolean {
      const npc = npcs.find((item) => item.def.id === id);
      return npc ? standThenPlace(npc, x, z, facing) : false;
    },
    home(id: string): boolean {
      const npc = npcs.find((item) => item.def.id === id);
      return npc ? standThenPlace(npc, npc.home.x, npc.home.z, npc.def.facing) : false;
    },
    sit(id: string, seat: Seat, arrival?: SeatArrival): boolean {
      const npc = npcs.find((item) => item.def.id === id);
      if (!npc) return false;
      endRide(npc);
      leaveSeat(npc);
      const taken: Taken = {
        seat,
        mode: 'stand',
        waiting: false,
        surfaceY: 0,
        floorY: 0,
        pose: null,
        headRad: 0,
      };
      npc.seated = taken;
      if (arrival && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        taken.arrival = { path: arrival, elapsed: 0 };
        npc.collider.setEnabled(false);
        approach(npc, taken, 0, player, 0);
      } else {
        takeSeat(npc, taken);
      }
      npc.dialog.reset();
      showLine(npc, null);
      return true;
    },
    stand(id: string): boolean {
      const npc = npcs.find((item) => item.def.id === id);
      const seat = npc ? leaveSeat(npc) : null;
      if (!npc || !seat) return false;
      standAt(npc, seat);
      return true;
    },
    seated(id: string): SeatedInfo | null {
      const taken = npcs.find((item) => item.def.id === id)?.seated;
      if (!taken) return null;
      const legs = taken.pose?.legs ?? [];
      return {
        seat: taken.seat.id,
        mode: taken.mode,
        waiting: taken.waiting,
        surfaceY: taken.surfaceY,
        floorY: taken.floorY,
        thighRad: legs.reduce((sum, leg) => sum + leg.thighRad, 0) / Math.max(legs.length, 1),
        grounded: taken.pose?.grounded ?? true,
      };
    },
    // talks hook: Mapsky's pool follows the talk progress (src/talks).
    setLines(id: string, lines: readonly string[]): boolean {
      const npc = npcs.find((item) => item.def.id === id);
      if (!npc) return false;
      npc.dialog = createDialog([...lines]);
      showLine(npc, null);
      return true;
    },
    ride(id: string, vehicle: Object3D, pose: RidePose): boolean {
      const npc = npcs.find((item) => item.def.id === id);
      if (!npc || npc.hidden) return false;
      if (npc.riding && npc.riding.vehicle !== vehicle) endRide(npc);
      const riding = npc.riding ?? startRide(npc, vehicle);
      npc.x = pose.x;
      npc.y = pose.y;
      npc.z = pose.z;
      npc.yaw = pose.yaw;
      npc.root.position.set(pose.x, pose.y, pose.z);
      vehicle.rotation.set(0, pose.yaw, pose.lean ?? 0);
      npc.figure.object.rotation.set(pose.bodyRad ?? 0, npc.def.modelYawRad ?? 0, 0);
      riding.shadow = pose.shadow ?? true;
      return true;
    },
    dismount(id: string): boolean {
      const npc = npcs.find((item) => item.def.id === id);
      return npc ? endRide(npc) : false;
    },
    list(): NpcInfo[] {
      return npcs.map((npc) => {
        const seat = npc.seated?.arrival ? null : npc.seated?.seat;
        return {
          id: npc.def.id,
          x: seat?.x ?? npc.x,
          y: npc.y,
          z: seat?.z ?? npc.z,
          distance: Math.hypot(player.x - npc.x, player.z - npc.z),
          loaded: npc.figure.info().loaded,
          visible: !npc.hidden,
          facing: seat?.yaw ?? (npc.riding || npc.seated?.arrival ? npc.yaw : npc.facing),
          line: npc.dialog.current,
          seat: npc.seated?.seat.id ?? null,
        };
      });
    },
    dispose(): void {
      window.removeEventListener('keydown', onKeyDown);
      hint.remove();
      for (const npc of npcs) {
        physics.world.removeCollider(npc.collider, false);
        physics.world.removeCollider(npc.legs, false);
        npc.nameTag.dispose();
        npc.bubble.tag?.remove();
        if (npc.def.id === 'ze') releaseChef(npc.figure.object);
        npc.figure.dispose();
        npc.root.removeFromParent();
      }
      npcs.length = 0;
    },
  };
}
