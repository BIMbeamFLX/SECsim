import {
  Bone, BoxGeometry, type BufferGeometry, CapsuleGeometry, CylinderGeometry,
  Float32BufferAttribute, MathUtils, MeshStandardMaterial, Skeleton, SkinnedMesh,
  SphereGeometry, TorusGeometry, Uint16BufferAttribute, Vector3,
} from 'three';
import { greyWardrobe } from '../../cinematic/scenes/office/grey';
import { boxAt, merge, tint } from '../../cinematic/scenes/office/kit';

const { coat, head, tones } = greyWardrobe;
const up = new Vector3(0, 1, 0);

/** The office silhouette in one draw. Rigid weights keep the lens, shoes and case square. */
export function streetPhotographer() {
  const bones: Bone[] = [];
  const parts: BufferGeometry[] = [];
  function joint(name: string, ...pieces: BufferGeometry[]): Bone {
    const bone = new Bone();
    bone.name = name;
    const part = merge(pieces);
    const count = part.attributes.position.count;
    const ids = new Uint16Array(count * 4);
    const weights = new Float32Array(count * 4);
    for (let i = 0; i < count * 4; i += 4) {
      ids[i] = bones.length;
      weights[i] = 1;
    }
    part.setAttribute('skinIndex', new Uint16BufferAttribute(ids, 4));
    part.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
    parts.push(part);
    bones.push(bone);
    return bone;
  }

  // Match the office GLB without losing the joints for lifting the camera and walking.
  const dial = (radius: number, thickness: number, z: number, colour: number) =>
    tint(new CylinderGeometry(radius, radius, thickness, 24)
      .rotateX(Math.PI / 2).translate(0, 0.012, z), colour);
  const face = head(0, false);
  tint(face[0], 0x6c7380);
  face.push(dial(0.069, 0.035, 0.082, 0x21242a), dial(0.066, 0.006, 0.101, 0xa2b0bc),
    dial(0.06, 0.004, 0.105, 0x14191f));
  for (let i = 0; i < 12; i++) {
    const tick = new BoxGeometry(i % 3 ? 0.003 : 0.005, 0.009, 0.002);
    tick.translate(0, 0.051, 0).rotateZ(i * Math.PI / 6).translate(0, 0.012, 0.108);
    face.push(tint(tick, 0xc8d1d7));
  }
  // Same twenty-first second as the bank's clock.
  for (const [length, turns] of [[0.05, 21 / 60], [0.033, -0.19]]) {
    const hand = new BoxGeometry(0.006, length, 0.002);
    hand.translate(0, length / 2, 0).rotateZ(-turns * Math.PI * 2).translate(0, 0.012, 0.111);
    face.push(tint(hand, 0xf4f5f1));
  }
  face.push(dial(0.006, 0.005, 0.112, 0xf4f5f1));
  const jacket = [
    tint(coat(0.5, 1.43), 0x494f58),
    tint(new CylinderGeometry(0.069, 0.078, 0.087, 12).translate(0, 1.482, 0), 0xf4f5f1),
    tint(new BoxGeometry(0.098, 0.171, 0.016).rotateX(-0.24)
      .translate(0, 1.397, 0.132), 0xf4f5f1),
    tint(new BoxGeometry(0.032, 0.205, 0.013).rotateX(-0.19)
      .translate(0, 1.367, 0.153), 0x101318),
  ];
  for (const side of [-1, 1]) {
    const lapel = new BoxGeometry(0.074, 0.268, 0.014);
    lapel.rotateZ(-side * 0.41).rotateX(-0.17).rotateY(side * 0.23);
    jacket.push(tint(lapel.translate(side * 0.071, 1.347, 0.142), 0x727d8d));
    for (const [height, depth] of [[1.193, 0.136], [1.072, 0.143], [0.951, 0.15]]) {
      jacket.push(tint(new CylinderGeometry(0.014, 0.016, 0.018, 8)
        .rotateX(Math.PI / 2).translate(side * 0.067, height, depth), 0x21242a));
    }
  }
  const trunk = joint('coat', ...jacket.map((piece) => piece.translate(0, -0.96, 0)));
  const hat = joint('bowler', ...face);
  const arm = joint('sleeve', tint(new CapsuleGeometry(0.056, 0.255, 3, 10), 0x494f58));
  const cuff = joint('cuff', tint(new CapsuleGeometry(0.049, 0.23, 3, 10), 0x494f58));
  const lens = (r: number, depth: number, z: number) =>
    new CylinderGeometry(r, r, depth, 18).rotateX(Math.PI / 2).translate(0, 0, z);
  const camera = joint('press-camera',
    tint(new BoxGeometry(0.225, 0.135, 0.08), 0x202124),
    tint(boxAt(0.22, 0.024, 0.081, 0, 0.048), 0xadaeaa),
    tint(boxAt(0.062, 0.036, 0.054, 0, 0.071), 0x181a1d),
    tint(boxAt(0.04, 0.022, 0.015, 0.074, 0.02, 0.04), 0xffe6be),
    tint(lens(0.059, 0.089, 0.077), 0x101218),
    tint(lens(0.056, 0.012, 0.119), 0xafb4b8),
    tint(lens(0.046, 0.008, 0.125), 0x162d36),
    tint(new SphereGeometry(0.012, 8, 6).translate(-0.018, 0.018, 0.129), 0xa1dcd9),
    tint(new SphereGeometry(0.058, 10, 8).translate(-0.118, -0.025, 0), tones.band));
  const other = joint('case-arm', tint(new CapsuleGeometry(0.052, 0.51, 4, 10), 0x494f58));
  const bag = joint('briefcase',
    tint(boxAt(0.35, 0.25, 0.09, 0, -0.29), tones.case),
    tint(new TorusGeometry(0.042, 0.009, 6, 12, Math.PI).translate(0, -0.04, 0), tones.case),
    tint(new SphereGeometry(0.053, 10, 8), tones.band));
  const legs = [-1, 1].map((side) => ({
    side,
    thigh: joint('thigh', tint(new CylinderGeometry(0.068, 0.057, 0.46, 10), 0x333840)),
    shin: joint('shin', tint(new CylinderGeometry(0.055, 0.052, 0.45, 10), 0x333840)),
    foot: joint(side < 0 ? 'left-shoe' : 'right-shoe',
      tint(boxAt(0.114, 0.084, 0.248, 0, -0.07, 0.052), tones.shoes)),
  }));
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.83 });
  const mesh = new SkinnedMesh(merge(parts), material);
  mesh.add(...bones);
  mesh.bind(new Skeleton(bones));
  mesh.name = 'stage:grey-gentleman';
  mesh.castShadow = true;
  // The bind pose has all joints at the origin. Include the hat and the swinging case.
  mesh.computeBoundingSphere();
  mesh.boundingSphere!.center.set(0, 0.93, 0);
  mesh.boundingSphere!.radius = 1.23;

  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const axis = new Vector3();
  function between(bone: Bone, from: Vector3, to: Vector3, length: number) {
    bone.position.lerpVectors(from, to, 0.5);
    axis.subVectors(from, to);
    bone.scale.y = axis.length() / length;
    bone.quaternion.setFromUnitVectors(up, axis.normalize());
  }

  return {
    mesh,
    /** Raise the viewfinder to the eye. Feet travel backwards at walking speed during contact. */
    pose(lift: number, steps: number, stride: number, breath: number, recoil: number) {
      const gait = MathUtils.smoothstep(steps, 0, 0.56);
      const swing = Math.sin(Math.PI * steps) * gait;
      const rise = Math.sin(Math.PI * steps) ** 2 * 0.032 * gait + breath;
      trunk.position.set(0, 0.96 + rise, 0);
      trunk.rotation.set(0.04 * lift + 0.06 * gait, -0.08 * swing, 0.026 * swing);
      hat.position.set(0, 1.60 + rise - lift * 0.03, 0.032 * lift + 0.034 * gait);
      hat.rotation.set(0.16 * (1 - lift) - recoil * 0.1, -0.04 * lift, 0.09 * lift);
      camera.position.set(-0.045, 1.12 + rise + 0.45 * lift,
        0.245 - 0.044 * lift + 0.11 * Math.sin(lift * Math.PI) - 0.07 * swing);
      camera.rotation.x = 0.26 * (1 - lift) - 0.055 * recoil;
      a.set(-0.195, 1.365 + rise, 0.01);
      c.copy(camera.position);
      c.x -= 0.118;
      c.y -= 0.025;
      // Keep the hand wrapped around the camera throughout its arc.
      axis.subVectors(c, a);
      const bend = Math.sqrt(0.309 ** 2 - axis.lengthSq() / 4);
      axis.normalize();
      b.set(-0.65, -1, -0.22);
      b.addScaledVector(axis, -b.dot(axis)).setLength(bend).addScaledVector(a, 0.5).addScaledVector(c, 0.5);
      between(arm, a, b, 0.31);
      between(cuff, b, c, 0.304);
      a.set(0.19, 1.365 + rise, 0);
      bag.position.set(0.316, 0.805 + rise + swing * swing * 0.025, 0.02 + 0.15 * swing);
      bag.rotation.x = -0.16 * swing;
      between(other, a, bag.position, 0.57);
      for (const { side, thigh, shin, foot } of legs) {
        const cycle = (steps + (side === 1 ? 1 : 0)) % 2;
        const air = Math.max(0, cycle - 1);
        const forward = cycle <= 1 ? 0.5 - cycle : MathUtils.smoothstep(air, 0, 1) - 0.5;
        const liftFoot = 0.135 * Math.sin(air * Math.PI) * gait;
        const z = forward * stride * gait;
        a.set(side * 0.091, 0.98 + rise - 0.104 * gait, 0);
        c.set(a.x, 0.07 + liftFoot, z);
        // Two equal 46 cm leg segments. Bend the knee towards the direction of travel.
        const dy = a.y - c.y;
        const k = Math.sqrt(Math.max(0, 0.46 ** 2 / (dy * dy + z * z) - 0.25));
        b.set(a.x, (a.y + c.y) / 2 + z * k, z / 2 + dy * k);
        between(thigh, a, b, 0.455);
        between(shin, b, c, 0.425);
        foot.position.copy(c);
        foot.rotation.x = liftFoot * 2.2;
      }
    },
    dispose() {
      mesh.removeFromParent();
      mesh.skeleton.dispose();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
