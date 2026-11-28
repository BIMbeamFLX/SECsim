import { Box3, Group, Quaternion, Vector3, type Bone, type Object3D } from 'three';
import { ASSET_BASE, ROSTER_DIR } from '../assets';
import { createTextSprite } from './label';
import { participantPortrait } from './participantPortraits';
import { Builder } from '../interiors/kit';
import { createAnimator } from '../player/avatar/animator';
import { loadCharacterModel, type CharacterModel } from '../player/avatar/model';

export type RosterId =
  | 'jin'
  | 'farmer'
  | 'handpacker'
  | 'secrab'
  | 'saltmonster'
  | 'honeybadger'
  | 'gigi'
  | 'flx600'
  | 'bitblitboi'
  | 'brainorb'
  | 'franchovy'
  | 'shadrach';

export interface RosterPlacement {
  id: RosterId;
  displayName?: string;
  x: number;
  y: number;
  z: number;
  heightM: number;
  yaw?: number;
  maxWidthM?: number;
  handstand?: boolean;
}

/** Aim a rig segment in world space, preserving the glTF joint's local axes and bone roll. */
function straighten(bone: Bone, child: Bone) {
  const origin = bone.getWorldPosition(new Vector3());
  const oldDirection = child.getWorldPosition(new Vector3()).sub(origin).normalize();
  const delta = new Quaternion().setFromUnitVectors(oldDirection, new Vector3(0, 1, 0));
  const worldRotation = bone.getWorldQuaternion(new Quaternion()).premultiply(delta);
  const parentRotation = bone.parent!.getWorldQuaternion(new Quaternion());
  bone.quaternion.copy(parentRotation.invert().multiply(worldRotation));
  bone.updateWorldMatrix(false, true);
}

/** The source bind pose stands on boots; the cliff scene bears weight on both hands. */
function invertOnHands(model: CharacterModel) {
  for (const side of ['left', 'right'] as const) {
    const upper = model.joints[`${side}UpperArm`];
    const elbow = model.joints[`${side}ForeArm`];
    const hand = model.joints[`${side}Hand`];
    if (upper && elbow && hand) {
      straighten(upper, elbow);
      straighten(elbow, hand);
    }
  }
  model.object.rotation.z = Math.PI;
  model.object.updateMatrixWorld(true);
  model.object.position.y -= new Box3().setFromObject(model.object, true).min.y;
}

/** Mount a locally installed crew avatar. Close or remove its anchor to release it, even mid-load. */
export function mountRosterFigure(parent: Object3D, at: RosterPlacement, draw?: () => void) {
  const anchor = new Group();
  anchor.name = at.id;
  anchor.position.set(at.x, at.y, at.z);
  anchor.rotation.y = at.yaw ?? 0;
  parent.add(anchor);
  let closed = false;
  let loaded: CharacterModel | undefined;
  let standIn: ReturnType<Builder['build']> | undefined;
  let animator: ReturnType<typeof createAnimator> | undefined;
  const badge = at.displayName && typeof document !== 'undefined'
    ? createTextSprite(at.displayName, {
      lineHeightM: 0.085, color: '#ffffff', background: 'rgb(8 14 24 / 70%)', maxChars: 24,
    }, participantPortrait(at.id)) : undefined;
  if (badge) {
    badge.sprite.position.y = at.heightM + 0.08;
    anchor.add(badge.sprite);
  }
  function dispose() {
    if (closed) return;
    closed = true;
    anchor.removeEventListener('removed', dispose);
    loaded?.object.removeFromParent();
    animator?.dispose();
    loaded?.dispose();
    standIn?.dispose();
    badge?.dispose();
    anchor.removeFromParent();
  }
  anchor.addEventListener('removed', dispose);
  if (typeof document !== 'undefined') {
    void loadCharacterModel(ASSET_BASE + ROSTER_DIR + at.id + '.glb', at.heightM).then(
      (model) => {
        if (closed) {
          model.dispose();
          return;
        }
        loaded = model;
        if (at.handstand) invertOnHands(model);
        else {
          animator = createAnimator(model);
          animator.update(0.18, 0);
        }
        if (at.maxWidthM) {
          const bounds = new Box3().setFromObject(model.object, true);
          const width = bounds.max.x - bounds.min.x;
          anchor.scale.setScalar(Math.min(1, at.maxWidthM / width));
        }
        anchor.add(model.object);
        draw?.();
      },
      () => {
        if (closed) return;
        // Clean installations can stage the role with a hooded, anonymous crew figure.
        const b = new Builder();
        const fabric = 0x414d56, hood = 0x283741;
        b.part('ball',0,1.04,0,0.47,0.7,0.31,fabric);
        b.part('ball',0,1.55,0,0.34,0.37,0.32,hood);
        b.box(0,1.57,0.15,0.23,0.07,0.033,0xb5bcb2);
        for (const side of [-1,1]) {
          b.box(side*0.113,0.4,0,0.16,0.8,0.19,hood);
          b.box(side*0.26,at.handstand ? 1.46 : 0.99,0,0.13,at.handstand ? 0.9 : 0.58,0.15,fabric);
        }
        standIn=b.build();
        if(at.handstand) {
          standIn.root.rotation.z=Math.PI;
          standIn.root.position.y=1.91;
        }
        anchor.scale.setScalar(at.heightM/(at.handstand ? 1.91 : 1.735));
        anchor.add(standIn.root);
        draw?.();
      },
    );
  }
  return dispose;
}
