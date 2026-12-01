import type RAPIER from '@dimforge/rapier3d-compat';
import { Group, type Scene } from 'three';
import { APP_BASE } from '../assets';
import { CONFIG } from '../config';
import type { PhysicsWorld } from '../physics/world';
import { type CharacterAvatar, createCharacterAvatar } from '../player/avatar';
import { turnTowards } from '../player/avatar/locomotion';
import { NPC, NPCS } from './data';
import { createTextSprite, type TextSprite } from './label';
import { participantPortrait } from './participantPortraits';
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
  /** False: draw no talk hint; the game shows hint() in its own prompt line. Default true. */
  ownHint?: boolean;
  /** False while the talk key must do nothing, e.g. while a story beat plays. Default true. */
  canTalk?: () => boolean;
  /** Own dialog for an NPC (e.g. FLX600's quips); null keeps the lines of its definition. */
  dialogFor?: (def: NpcDef) => Dialog | null;
}

/** All NPCs of the world: figures, colliders, name tags and dialogs. */
export interface NpcSystem {
  /** Advance animation, looking and the talk hint for the player position. */
  update(dt: number, player: GroundPoint): void;
  /** Talk to the nearest NPC in range, as the talk key does; returns the line shown. */
  talk(): string | null;
  /** Talk hint for the NPC in range, e.g. "T: talk to Gigi"; null if none. */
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
  /** Replace an NPC's lines: the dialog starts over, the bubble closes; false if unknown. */
  setLines(id: string, lines: readonly string[]): boolean; // talks hook
  dispose(): void;
}

interface Npc {
  def: NpcDef;
  x: number;
  y: number;
  z: number;
  root: Group;
  figure: CharacterAvatar;
  collider: RAPIER.Collider;
  nameTag: TextSprite;
  bubble: TextSprite;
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
}

const NAME_STYLE = {
  lineHeightM: 0.085,
  color: '#ffffff',
  background: 'rgb(8 14 24 / 70%)',
  maxChars: 24,
};
const BUBBLE_STYLE = {
  lineHeightM: 0.1,
  color: '#101820',
  background: 'rgb(255 255 255 / 94%)',
  maxChars: 26,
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
    const figure = createCharacterAvatar({
      name: def.id,
      storyActor: true,
      url: `${def.appModel ? APP_BASE : baseUrl}${def.model}`,
      heightM: body,
      tint: def.tint,
      depthFixes: def.depthFixes,
      onError: options.onError,
    });
    // "avatar" stays unique to the player figure, also while it hangs on a vehicle seat.
    figure.object.name = `npc-figure:${def.id}`;
    figure.object.rotation.y = def.facing + (def.modelYawRad ?? 0);
    figure.object.position.y = hover;
    root.add(figure.object);
    const nameTag = createTextSprite(def.name, NAME_STYLE, participantPortrait(def.id));
    nameTag.sprite.position.y = height + NPC.nameGapM;
    const bubble = createTextSprite('', BUBBLE_STYLE);
    bubble.sprite.position.y = nameTag.sprite.position.y + nameTag.sprite.scale.y + 0.06;
    bubble.sprite.visible = false;
    root.add(nameTag.sprite, bubble.sprite);
    scene.add(root);
    const half = Math.max(height / 2 - NPC.colliderRadiusM, 0.01);
    const collider = physics.world.createCollider(
      physics.rapier.ColliderDesc.capsule(half, NPC.colliderRadiusM).setTranslation(
        point.x,
        y + height / 2,
        point.z,
      ),
    );
    npcs.push({
      def,
      x: point.x,
      y,
      z: point.z,
      root,
      figure,
      collider,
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
    });
  }

  function place(npc: Npc, x: number, z: number, facing?: number): boolean {
    const point = options.nearestFree(x, z);
    if (!point) return false;
    npc.x = point.x;
    npc.z = point.z;
    npc.y = options.heightAt(point.x, point.z);
    npc.root.position.set(npc.x, npc.y, npc.z);
    npc.collider.setTranslation({ x: npc.x, y: npc.y + npc.height / 2, z: npc.z });
    if (facing !== undefined && Number.isFinite(facing)) {
      npc.facing = facing;
      npc.yaw = facing;
      npc.figure.object.rotation.y = facing + (npc.def.modelYawRad ?? 0);
    }
    npc.dialog.reset();
    showLine(npc, null);
    return true;
  }

  function showLine(npc: Npc, line: string | null): void {
    npc.bubble.sprite.visible = line !== null;
    if (line !== null) npc.bubble.setText(line);
  }

  function nearestInRange(): Npc | null {
    let best: Npc | null = null;
    for (const npc of npcs) {
      if (npc.distance < NPC.ranges.talkM && (!best || npc.distance < best.distance)) best = npc;
    }
    return best;
  }

  function talk(): string | null {
    const npc = nearestInRange();
    if (!npc) return null;
    const line = npc.dialog.next();
    showLine(npc, line);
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
    speaking(): boolean {
      return npcs.some((npc) => !npc.hidden && npc.bubble.sprite.visible);
    },
    update(dt: number, at: GroundPoint): void {
      player.x = at.x;
      player.z = at.z;
      clockS += dt;
      const bob = Math.sin((clockS * 2 * Math.PI) / NPC.bobPeriodS) * NPC.bobM;
      for (const npc of npcs) {
        npc.distance = npc.hidden ? Infinity : Math.hypot(at.x - npc.x, at.z - npc.z);
        if (npc.hidden) continue;
        const target = lookTarget(npc.facing, npc, at, NPC.ranges.noticeM);
        npc.yaw = turnTowards(npc.yaw, target, NPC.bodyTurnRate, dt);
        const wantedHead = headYawFor(npc.yaw, target, NPC.headYawMaxRad);
        npc.headYaw += (wantedHead - npc.headYaw) * (1 - Math.exp(-NPC.headTurnRate * dt));
        npc.figure.object.rotation.y = npc.yaw + (npc.def.modelYawRad ?? 0);
        npc.figure.setHeadYaw(npc.headYaw);
        npc.figure.tick(dt);
        if (npc.hover > 0) npc.figure.object.position.y = npc.hover + bob;
        const opacity = nameOpacity(npc.distance, NPC.ranges.nameNearM, NPC.ranges.nameFarM);
        npc.nameTag.sprite.visible = opacity > 0 && !options.labelsHidden?.();
        npc.nameTag.sprite.material.opacity = opacity;
        if (npc.distance >= NPC.ranges.talkM && npc.dialog.current !== null) {
          npc.dialog.reset();
          showLine(npc, null);
        }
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
      npc.collider.setEnabled(!hidden);
      if (hidden) showLine(npc, null);
      return true;
    },
    moveTo(id: string, x: number, z: number, facing?: number): boolean {
      const npc = npcs.find((item) => item.def.id === id);
      return npc ? place(npc, x, z, facing) : false;
    },
    home(id: string): boolean {
      const npc = npcs.find((item) => item.def.id === id);
      return npc ? place(npc, npc.home.x, npc.home.z, npc.def.facing) : false;
    },
    // talks hook: Mapsky's pool follows the talk progress (src/talks).
    setLines(id: string, lines: readonly string[]): boolean {
      const npc = npcs.find((item) => item.def.id === id);
      if (!npc) return false;
      npc.dialog = createDialog([...lines]);
      showLine(npc, null);
      return true;
    },
    list(): NpcInfo[] {
      return npcs.map((npc) => ({
        id: npc.def.id,
        x: npc.x,
        y: npc.y,
        z: npc.z,
        distance: Math.hypot(player.x - npc.x, player.z - npc.z),
        loaded: npc.figure.info().loaded,
        visible: !npc.hidden,
        facing: npc.facing,
        line: npc.dialog.current,
      }));
    },
    dispose(): void {
      window.removeEventListener('keydown', onKeyDown);
      hint.remove();
      for (const npc of npcs) {
        physics.world.removeCollider(npc.collider, false);
        npc.nameTag.dispose();
        npc.bubble.dispose();
        npc.figure.dispose();
        npc.root.removeFromParent();
      }
      npcs.length = 0;
    },
  };
}
