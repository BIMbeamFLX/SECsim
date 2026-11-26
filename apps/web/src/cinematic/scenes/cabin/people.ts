/**
 * Passengers of the cabin set: the game's crowd figures (assets/models/crowd, CC0) seated in
 * their own sit clip, baked into static meshes with their clothes tinted per person: one mesh per
 * block of three rows on one side of the aisle, so thirty people cost six draw calls at most and
 * a close camera draws only the blocks it sees. The vertex shader lets them breathe and sway a
 * little and, for the applause after the landing, blends to two baked arm poses (hands up, hands
 * together). They take the sun's shadow but throw none: the map is drawn only when the scene
 * changes, so moving hands would leave stale shadows, and the crowd would double the cost of a
 * redraw. Without the files (a fresh clone) the same seats take a mannequin built in code, with
 * the same poses.
 */
import {
  AnimationMixer,
  type Bone,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createRng, hashInt } from '../../../util/random';
import {
  checkFigureManifest,
  CROWD_DIR,
  type FigureManifest,
  pickTints,
} from '../../../world/layers/crowd/library';
import { type Passenger, passengers, ROW_Z, SEAT, SEAT_X } from './layout';
import { Mesher, rgb, type Rgb } from './mesher';
import { reach } from './sit';

/** Crowd figures the cabin seats, in load order (every one has a sit clip). */
export const CABIN_FIGURES = [
  'tee_m',
  'blouse_f',
  'shirt_m',
  'jacket_f',
  'elder_m',
  'tee_f',
  'suit_m',
  'sundress_f',
] as const;

/** Rows the low tier seats: the back two are only seen small, down the aisle in s19. */
export const LOW_TIER_ROWS = 7;

/** The passengers a tier seats. */
export function seatedPassengers(quality: 'low' | 'medium' | 'high'): Passenger[] {
  const list = passengers();
  return quality === 'low' ? list.filter((p) => p.row < LOW_TIER_ROWS) : list;
}

/**
 * Figures loaded per tier. Low loads all eight too (small files, no draw cost): with four, the
 * same faces repeated row after row in the clap shot.
 */
export const CABIN_FIGURE_COUNT = { low: 8, medium: 8, high: 8 } as const;

/** One loaded crowd figure, ready to bake. */
export interface PassengerSource {
  manifest: FigureManifest;
  scene: Object3D;
  near: SkinnedMesh;
  far: SkinnedMesh;
  mixer: AnimationMixer;
  sitSeconds: number;
  dispose(): void;
}

/** A person baked in figure space: feet on y = 0, looking towards +z. */
export interface BakedPerson {
  position: Float32Array;
  /** Offsets to the pose with raised hands, and from there to hands together. */
  up: Float32Array;
  clap: Float32Array;
  color: Float32Array;
  index: ArrayLike<number>;
  /** Hip joint in figure space. */
  hip: Vector3;
  /** Top of the head, metres. */
  topY: number;
}

function firstSkinned(root: Object3D): SkinnedMesh {
  let found: SkinnedMesh | null = null;
  root.traverse((child) => {
    if (!found && (child as SkinnedMesh).isSkinnedMesh) found = child as SkinnedMesh;
  });
  if (!found) throw new Error('crowd figure without a skinned mesh');
  return found;
}

/** Load the crowd figures of the cabin; a missing file drops that figure, never the set. */
export async function loadPassengerSources(
  baseUrl: string,
  count: number,
): Promise<PassengerSource[]> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const loaded = await Promise.all(
    CABIN_FIGURES.slice(0, count).map(async (name): Promise<PassengerSource | null> => {
      try {
        const folder = `${baseUrl}${CROWD_DIR}${name}/`;
        const response = await fetch(`${folder}manifest.json`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const manifest = checkFigureManifest(await response.json());
        const [lod0, lod1] = await Promise.all([
          loader.loadAsync(`${folder}lod0.glb`),
          loader.loadAsync(`${folder}lod1.glb`),
        ]);
        const sit = lod0.animations.find((clip) => clip.name === 'sit');
        if (!sit) throw new Error('no sit clip');
        lod0.scene.updateMatrixWorld(true);
        lod1.scene.updateMatrixWorld(true);
        const near = firstSkinned(lod0.scene);
        const light = firstSkinned(lod1.scene);
        // The light mesh rides the full figure's skeleton, so one posed rig bakes both: as in
        // the world's crowd, it joins the full mesh's parent and binds to its joints by name.
        const joints = new Map<string, Bone>();
        lod0.scene.traverse((child) => {
          if ((child as Bone).isBone) joints.set(child.name, child as Bone);
        });
        const bones = light.skeleton.bones.map((bone) => joints.get(bone.name));
        if (bones.some((bone) => !bone)) throw new Error('lod1 joints differ');
        const far = new SkinnedMesh(light.geometry, light.material);
        (near.parent ?? lod0.scene).add(far);
        far.bind(
          new Skeleton(bones as Bone[], light.skeleton.boneInverses.map((m) => m.clone())),
          light.bindMatrix.clone(),
        );
        const mixer = new AnimationMixer(lod0.scene);
        mixer.clipAction(sit).play();
        return {
          manifest,
          scene: lod0.scene,
          near,
          far,
          mixer,
          sitSeconds: sit.duration,
          dispose(): void {
            mixer.stopAllAction();
            near.geometry.dispose();
            far.geometry.dispose();
            for (const mesh of [near, far]) {
              for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
                mat.dispose();
              }
            }
          },
        };
      } catch (error) {
        console.warn(`cabin passenger ${name} skipped:`, error);
        return null;
      }
    }),
  );
  return loaded.filter((source): source is PassengerSource => source !== null);
}

function findBone(root: Object3D, pattern: RegExp): Object3D | null {
  let found: Object3D | null = null;
  root.traverse((child) => {
    const key = child.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!found && (child as Bone).isBone && pattern.test(key)) found = child;
  });
  return found;
}

/**
 * The two arms of a crowd rig as (upper, lower, hand), with the side each is on (+1 is +x),
 * measured from the hip so a figure that sits off centre still gets its sides right.
 */
function arms(
  root: Object3D,
  hipX: number,
): { upper: Object3D; lower: Object3D; hand: Object3D; out: number }[] {
  const list: { upper: Object3D; lower: Object3D; hand: Object3D; out: number }[] = [];
  for (const side of ['l', 'r']) {
    const upper = findBone(root, new RegExp(`^upperarm${side}$`));
    const lower = findBone(root, new RegExp(`^lowerarm${side}$`));
    const hand = findBone(root, new RegExp(`^(wrist|palm|hand)${side}$`));
    if (!upper || !lower || !hand) continue;
    const x = upper.getWorldPosition(new Vector3()).x - hipX;
    list.push({ upper, lower, hand, out: Math.sign(x) || (side === 'l' ? 1 : -1) });
  }
  return list;
}

/**
 * Wrist targets of the applause, relative to the middle between the shoulders (figure space,
 * looking to +z): hands in front of the chest, forearms rising forwards. The hands carry on past
 * the wrist along the forearm, so the wrists stay a hand's width apart: then the fingers meet in
 * the middle instead of crossing into an X.
 */
export const APPLAUSE = {
  raised: { gapM: 0.16, liftM: -0.02, aheadM: 0.3 },
  together: { gapM: 0.075, liftM: 0.02, aheadM: 0.33 },
  /** Elbows hang down and a little out. */
  pole: [0.35, -1, -0.05] as const,
} as const;

function skinnedPositions(mesh: SkinnedMesh): Float32Array {
  const count = mesh.geometry.attributes.position.count;
  const out = new Float32Array(count * 3);
  const v = new Vector3();
  for (let i = 0; i < count; i += 1) {
    mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
    out[i * 3] = v.x;
    out[i * 3 + 1] = v.y;
    out[i * 3 + 2] = v.z;
  }
  return out;
}

/**
 * Bake one person from a figure: the sit clip at `clipS`, clothes and skin tinted by `seed`,
 * plus the two applause poses as offsets. `lod` picks the full or the light mesh.
 */
export function bakePerson(
  source: PassengerSource,
  lod: 'near' | 'far',
  clipS: number,
  seed: number,
): BakedPerson {
  const mesh = source[lod];
  source.mixer.setTime(clipS % source.sitSeconds);
  source.scene.updateMatrixWorld(true);
  const position = skinnedPositions(mesh);
  const hipBone = findBone(source.scene, /^hips$/);
  const hip = hipBone ? hipBone.getWorldPosition(new Vector3()) : new Vector3(0, 0.55, 0);
  // The mixer only rewrites values that change: remember the clip's pose to put it back.
  const rig: { bone: Object3D; quaternion: Quaternion }[] = [];
  source.scene.traverse((child) => {
    if ((child as Bone).isBone) rig.push({ bone: child, quaternion: child.quaternion.clone() });
  });
  const limbs = arms(source.scene, hip.x);
  // The sit clip bends the wrists to lay the hands flat on the lap; kept while clapping, that
  // bend pointed the hands out sideways. The bind pose has them straight on from the forearm.
  const straight = limbs.map(() => new Quaternion());
  {
    const kept = rig.map((r) => [r.bone.position.clone(), r.bone.scale.clone()]);
    source.near.skeleton.pose();
    limbs.forEach((arm, i) => straight[i].copy(arm.hand.quaternion));
    rig.forEach((r, i) => {
      r.bone.quaternion.copy(r.quaternion);
      r.bone.position.copy(kept[i][0]);
      r.bone.scale.copy(kept[i][1]);
    });
    source.scene.updateMatrixWorld(true);
  }
  const chest = new Vector3();
  for (const arm of limbs) chest.add(arm.upper.getWorldPosition(new Vector3()));
  if (limbs.length > 0) chest.multiplyScalar(1 / limbs.length);
  else chest.copy(hip).setY(hip.y + 0.45);
  // Applause: hands in front of the chest, apart, then together.
  const poseHands = (at: { gapM: number; liftM: number; aheadM: number }): Float32Array => {
    limbs.forEach((arm, i) => {
      const target = new Vector3(hip.x + arm.out * at.gapM, chest.y + at.liftM,
        chest.z + at.aheadM);
      const [px, py, pz] = APPLAUSE.pole;
      reach(arm.upper, arm.lower, arm.hand, target, new Vector3(arm.out * px, py, pz));
      arm.hand.quaternion.copy(straight[i]);
    });
    source.scene.updateMatrixWorld(true);
    return skinnedPositions(mesh);
  };
  const raised = poseHands(APPLAUSE.raised);
  const together = poseHands(APPLAUSE.together);
  for (const saved of rig) saved.bone.quaternion.copy(saved.quaternion);
  source.scene.updateMatrixWorld(true);
  const up = new Float32Array(position.length);
  const clap = new Float32Array(position.length);
  let topY = 0;
  for (let i = 0; i < position.length; i += 1) {
    up[i] = raised[i] - position[i];
    clap[i] = together[i] - raised[i];
    if (i % 3 === 1) topY = Math.max(topY, position[i]);
  }
  const geometry = mesh.geometry;
  const tints = pickTints(source.manifest, seed);
  const byRegion: Rgb[] = [[1, 1, 1], tints.top, tints.bottom, tints.skin];
  const count = geometry.attributes.position.count;
  const color = new Float32Array(count * 3);
  const vertexColor = geometry.attributes.color;
  const region = geometry.attributes._region;
  for (let i = 0; i < count; i += 1) {
    const slot = region ? Math.min(Math.max(Math.round(region.getX(i) * 4), 0), 3) : 0;
    const tint = byRegion[slot];
    color[i * 3] = (vertexColor ? vertexColor.getX(i) : 1) * tint[0];
    color[i * 3 + 1] = (vertexColor ? vertexColor.getY(i) : 1) * tint[1];
    color[i * 3 + 2] = (vertexColor ? vertexColor.getZ(i) : 1) * tint[2];
  }
  const index = geometry.getIndex();
  const indices = index
    ? Array.from({ length: index.count }, (_, i) => index.getX(i))
    : Array.from({ length: count }, (_, i) => i);
  return { position, up, clap, color, index: indices, hip, topY };
}

const SKIN_TONES = [0xf1d3b8, 0xe6bc98, 0xd39f7a, 0xb47b57, 0x8d5a3b, 0x5f3b26] as const;
const TOPS = [
  0xf2f0ea, 0x8fb8de, 0x24344f, 0xb23a36, 0xe07a5f, 0xd9a441, 0x6b7342, 0x3f7d5a, 0x2f7f86,
  0x8a8d91, 0xd98aa6, 0x9b86c4,
] as const;
const BOTTOMS = [0x3c5a80, 0x283a55, 0x222222, 0xc8b58e, 0x6e7073, 0x59603b] as const;
const HAIR = [0x1c1612, 0x3a2a1c, 0x6b4a2c, 0xa98a5a, 0x8d8d8d, 0xd8d4cc] as const;

/** Ring of `n` points of an ellipse in the x-z plane at height y, as the loft wants them. */
function ellipse(cx: number, y: number, cz: number, rx: number, rz: number, n: number): Vector3[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return new Vector3(cx + Math.cos(a) * rx, y, cz - Math.sin(a) * rz);
  });
}

/** A limb from a to b as a tapered tube of five sides. */
function limb(m: Mesher, a: Vector3, b: Vector3, ra: number, rb: number, color: Rgb): void {
  const axis = new Vector3().subVectors(b, a).normalize();
  const side = new Vector3(1, 0, 0);
  if (Math.abs(axis.dot(side)) > 0.9) side.set(0, 0, 1);
  const u = new Vector3().crossVectors(axis, side).normalize();
  const v = new Vector3().crossVectors(axis, u).normalize();
  const ring = (p: Vector3, r: number): Vector3[] =>
    Array.from({ length: 5 }, (_, i) => {
      const t = (i / 5) * Math.PI * 2;
      return p.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(v, Math.sin(t) * r);
    });
  m.loft([ring(a, ra), ring(b, rb)], () => ({ color }), { start: true, end: true });
}

/**
 * The stand-in passenger built in code, in figure space like a baked one: a seated person with
 * head, hair, trunk, arms on the lap and legs. About 330 triangles.
 */
export function mannequinPerson(seed: number): BakedPerson {
  const rest = mannequinMesh(seed, 'lap');
  const raised = mannequinMesh(seed, 'raised');
  const together = mannequinMesh(seed, 'together');
  const position = rest.getAttribute('position').array as Float32Array;
  const a = raised.getAttribute('position').array as Float32Array;
  const b = together.getAttribute('position').array as Float32Array;
  const up = new Float32Array(position.length);
  const clap = new Float32Array(position.length);
  for (let i = 0; i < position.length; i += 1) {
    up[i] = a[i] - position[i];
    clap[i] = b[i] - a[i];
  }
  const index = rest.getIndex();
  const hipY = MANNEQUIN_HIP_Y;
  const baked: BakedPerson = {
    position: new Float32Array(position),
    up,
    clap,
    color: new Float32Array(rest.getAttribute('color').array as Float32Array),
    index: index ? Array.from(index.array as ArrayLike<number>) : [],
    hip: new Vector3(0, hipY, 0),
    topY: hipY + 0.69 + 0.125,
  };
  rest.dispose();
  raised.dispose();
  together.dispose();
  return baked;
}

const MANNEQUIN_HIP_Y = 0.53;

/** The stand-in with its arms on the lap or in one of the two applause poses. */
function mannequinMesh(seed: number, arms: 'lap' | 'raised' | 'together'): BufferGeometry {
  const pick = <T>(list: readonly T[], salt: number): T => list[hashInt(seed + salt) % list.length];
  const skin = rgb(pick(SKIN_TONES, 11));
  const top = rgb(pick(TOPS, 23));
  const bottom = rgb(pick(BOTTOMS, 37));
  const hair = rgb(pick(HAIR, 41));
  const m = new Mesher();
  const hipY = MANNEQUIN_HIP_Y;
  // Trunk: hips to shoulders, leaning back a little.
  const trunk = [
    ellipse(0, hipY - 0.06, -0.02, 0.17, 0.12, 8),
    ellipse(0, hipY + 0.14, -0.03, 0.16, 0.11, 8),
    ellipse(0, hipY + 0.36, -0.06, 0.185, 0.115, 8),
    ellipse(0, hipY + 0.5, -0.075, 0.15, 0.095, 8),
    ellipse(0, hipY + 0.54, -0.08, 0.06, 0.055, 8),
  ];
  m.loft(trunk, (ring) => ({ color: ring === 0 ? bottom : top, shade: ring === 0 ? 0.8 : 1 }),
    { start: true });
  const headY = hipY + 0.69;
  m.loft(
    [
      ellipse(0, hipY + 0.52, -0.08, 0.05, 0.05, 8),
      ellipse(0, headY - 0.1, -0.07, 0.075, 0.085, 8),
      ellipse(0, headY, -0.07, 0.092, 0.105, 8),
      ellipse(0, headY + 0.09, -0.075, 0.075, 0.09, 8),
      ellipse(0, headY + 0.125, -0.08, 0.03, 0.04, 8),
    ],
    (ring, point) => {
      // Hair: the top, and the back half down to the neck.
      const back = point >= 1 && point <= 3;
      const isHair = ring >= 3 || (ring === 2 && back) || (ring === 1 && point === 2);
      return { color: isHair ? hair : skin };
    },
    { end: true },
  );
  for (const side of [-1, 1] as const) {
    const shoulder = new Vector3(side * 0.19, hipY + 0.47, -0.07);
    // Lap; applause: forearms rise forwards, the hands meet in the middle.
    const pose = {
      lap: { elbow: [0.23, 0.2, 0], hand: [0.13, 0.1, 0.27], tip: [-0.02, -0.005, 0.07] },
      raised: { elbow: [0.22, 0.24, 0.1], hand: [0.15, 0.42, 0.26], tip: [-0.025, 0.05, 0.05] },
      together: { elbow: [0.2, 0.25, 0.12], hand: [0.065, 0.45, 0.27], tip: [-0.03, 0.06, 0.04] },
    }[arms];
    const elbow = new Vector3(side * pose.elbow[0], hipY + pose.elbow[1], pose.elbow[2]);
    const hand = new Vector3(side * pose.hand[0], hipY + pose.hand[1], pose.hand[2]);
    const tip = new Vector3(side * pose.tip[0], pose.tip[1], pose.tip[2]);
    limb(m, shoulder, elbow, 0.05, 0.042, top);
    limb(m, elbow, hand, 0.04, 0.032, top);
    limb(m, hand, hand.clone().add(tip), 0.034, 0.026, skin);
    const hip = new Vector3(side * 0.09, hipY, 0);
    const knee = new Vector3(side * 0.12, hipY - 0.03, 0.43);
    const ankle = new Vector3(side * 0.12, 0.09, 0.47);
    limb(m, hip, knee, 0.08, 0.06, bottom);
    limb(m, knee, ankle, 0.055, 0.042, bottom);
    limb(m, ankle.clone().setY(0.04), new Vector3(side * 0.12, 0.035, 0.63), 0.045, 0.035,
      rgb(0x2a2420));
  }
  return m.build();
}

/** Uniform handles of the passenger material. */
export interface PassengerMotion {
  /** Advance the idle motion, seconds. */
  setTime(clock: number): void;
  /** Applause: hands raised 0 to 1, clapping amount 0 to 1 and its time for the beat. */
  setApplause(raised: number, clapping: number, t: number): void;
}

/** The passengers, one mesh per block of rows, with their motion handles and what they cost. */
export interface PassengerMesh extends PassengerMotion {
  /** Group of the blocks; every block culls on its own, all share one material. */
  mesh: Group;
  blocks: Mesh[];
  triangles: number;
  /** True when built from the crowd files, false for the stand-in mannequins. */
  fromFiles: boolean;
  /** People seated. */
  count: number;
  /** Free the shared material (disposeTree frees the geometry). */
  dispose(): void;
}

/** How far the hip joint sits behind the seat centre, and above the cushion, metres. */
const HIP_BACK_M = 0.08;

/**
 * Rows per passenger block; each side of the aisle is its own block. A block is one draw call
 * with its own bounds, so a close camera (the two-shot, the tray, an inset) draws only the
 * people near it.
 */
export const PASSENGER_BLOCK_ROWS = 3;

/** Extra radius of a block's bounds for the idle sway, metres. */
const SWAY_MARGIN_M = 0.03;

const MOTION_HEAD = `#include <common>
attribute vec3 aUp;
attribute vec3 aClap;
attribute vec2 aPerson;
uniform float uCabinTime;
uniform float uCabinUp;
uniform float uCabinClap;
uniform float uCabinBeat;`;

/** Vertex motion: sway, then the applause (hands up, then together and apart on the beat). */
const MOTION_BODY = `#include <begin_vertex>
float cabinPhase = aPerson.x;
float cabinWeight = aPerson.y * aPerson.y;
transformed.x += sin(uCabinTime * 0.61 + cabinPhase) * 0.007 * cabinWeight;
transformed.z += sin(uCabinTime * 0.47 + cabinPhase * 1.7) * 0.006 * cabinWeight;
transformed.y += sin(uCabinTime * 1.25 + cabinPhase * 0.6) * 0.0035 * aPerson.y;
float cabinClap = uCabinClap * (0.5 + 0.5 * sin(uCabinBeat * 22.0 + cabinPhase));
transformed += aUp * uCabinUp + aClap * cabinClap;`;

/**
 * Seat the passengers of `list`: baked crowd figures when `sources` has any, else mannequins.
 * `nearLod` gives the people close to a camera the full mesh (never on the low tier).
 */
export function buildPassengers(
  sources: readonly PassengerSource[],
  list: readonly Passenger[],
  nearLod: boolean,
): PassengerMesh {
  const uniforms = {
    uCabinTime: { value: 0 },
    uCabinUp: { value: 0 },
    uCabinClap: { value: 0 },
    uCabinBeat: { value: 0 },
  };
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  material.name = 'cabin-passengers';
  material.customProgramCacheKey = () => 'cabin-passengers';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', MOTION_HEAD)
      .replace('#include <begin_vertex>', MOTION_BODY);
  };
  const group = new Group();
  group.name = 'cabin-passengers';
  const blocks: Mesh[] = [];
  let triangles = 0;
  const rng = createRng('intro:cabin:people');
  const rows = new Map<number, { p: Passenger; n: number }[]>();
  list.forEach((p, n) => {
    // Blocks of three rows on one side of the aisle (seats 0 to 2 port, 3 to 5 starboard).
    const block = Math.floor(p.row / PASSENGER_BLOCK_ROWS) * 2 + (p.col < 3 ? 0 : 1);
    if (!rows.has(block)) rows.set(block, []);
    rows.get(block)?.push({ p, n });
  });
  for (const [block, seated] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
    const positions: number[] = [];
    const ups: number[] = [];
    const claps: number[] = [];
    const colors: number[] = [];
    const persons: number[] = [];
    const indices: number[] = [];
    for (const { p, n } of seated) {
      const seed = hashInt(p.row * 31 + p.col * 7 + 1009);
      let person: BakedPerson;
      let seatHeight = 0.44;
      if (sources.length > 0) {
        const source = sources[(p.figure + n) % sources.length];
        seatHeight = source.manifest.seat?.height_m ?? 0.44;
        person = bakePerson(source, nearLod && p.near ? 'near' : 'far',
          rng.range(0, source.sitSeconds), seed);
      } else {
        person = mannequinPerson(seed);
        seatHeight = 0.45;
      }
      const first = positions.length / 3;
      const scale = 0.96 + 0.08 * ((p.size - 0.92) / 0.16);
      const seatX = SEAT_X[p.col];
      const seatZ = ROW_Z[p.row] + HIP_BACK_M;
      const baseY = SEAT.panY - seatHeight * scale;
      const span = Math.max(person.topY - person.hip.y, 0.1);
      for (let i = 0; i < person.position.length; i += 3) {
        // Figure space looks to +z; the seats look to -z. Scale about the hip on the cushion.
        const fx = (person.position[i] - person.hip.x) * scale;
        const fy = person.position[i + 1] * scale;
        const fz = (person.position[i + 2] - person.hip.z) * scale;
        positions.push(seatX - fx, baseY + fy, seatZ - fz);
        ups.push(-person.up[i] * scale, person.up[i + 1] * scale, -person.up[i + 2] * scale);
        claps.push(-person.clap[i] * scale, person.clap[i + 1] * scale,
          -person.clap[i + 2] * scale);
        colors.push(person.color[i], person.color[i + 1], person.color[i + 2]);
        // Sway grows from the hips to the head; legs and feet stay put.
        const weight = Math.min(Math.max((person.position[i + 1] - person.hip.y) / span, 0), 1);
        persons.push(p.phase, weight);
      }
      for (let i = 0; i < person.index.length; i += 1) indices.push(first + person.index[i]);
    }
    const geometry = geometryOf(positions, colors, indices);
    geometry.setAttribute('aUp', new BufferAttribute(new Float32Array(ups), 3));
    geometry.setAttribute('aClap', new BufferAttribute(new Float32Array(claps), 3));
    geometry.setAttribute('aPerson', new BufferAttribute(new Float32Array(persons), 2));
    geometry.boundingSphere = motionBounds(positions, ups, claps);
    const mesh = new Mesh(geometry, material);
    mesh.name = `cabin-passengers-${block}`;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    blocks.push(mesh);
    triangles += indices.length / 3;
  }
  return {
    mesh: group,
    blocks,
    triangles,
    fromFiles: sources.length > 0,
    count: list.length,
    setTime(clock: number): void {
      uniforms.uCabinTime.value = clock;
    },
    setApplause(raised: number, clapping: number, t: number): void {
      uniforms.uCabinUp.value = raised;
      uniforms.uCabinClap.value = clapping;
      uniforms.uCabinBeat.value = t;
    },
    dispose(): void {
      material.dispose();
    },
  };
}

/** Sphere around every pose the shader can reach: seated, hands up, hands together, swaying. */
export function motionBounds(positions: number[], ups: number[], claps: number[]): Sphere {
  const box = new Box3();
  const v = new Vector3();
  for (let i = 0; i < positions.length; i += 3) {
    v.set(positions[i], positions[i + 1], positions[i + 2]);
    box.expandByPoint(v);
    v.x += ups[i];
    v.y += ups[i + 1];
    v.z += ups[i + 2];
    box.expandByPoint(v);
    v.x += claps[i];
    v.y += claps[i + 1];
    v.z += claps[i + 2];
    box.expandByPoint(v);
  }
  const sphere = box.getBoundingSphere(new Sphere());
  sphere.radius += SWAY_MARGIN_M;
  return sphere;
}

function geometryOf(positions: number[], colors: number[], indices: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  const big = positions.length / 3 > 65535;
  geometry.setIndex(
    new BufferAttribute(big ? new Uint32Array(indices) : new Uint16Array(indices), 1),
  );
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}