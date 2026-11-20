import {
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Object3D,
} from 'three';
import { CONFIG } from '../config';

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
