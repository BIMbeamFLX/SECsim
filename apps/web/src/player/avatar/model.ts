import {
  type AnimationClip,
  type Bone,
  Box3,
  Group,
  type Material,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type SkinnedMesh,
  type Texture,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { findJoints, type JointKey } from './joints';

/** A loaded, normalised character: origin at the feet, looking towards +z, metres. */
export interface CharacterModel {
  /** Root to add to the scene and to move; carries no correction itself. */
  readonly object: Group;
  /** Root of the glTF scene: animation root, holds the scale and axis correction. */
  readonly scene: Object3D;
  readonly clips: readonly AnimationClip[];
  readonly joints: Partial<Record<JointKey, Bone>>;
  readonly bones: readonly Bone[];
  /** Height of the file's figure before scaling, in its own units. */
  readonly sourceHeight: number;
  /** Yaw the file's figure looked towards before correction, radians; 0 is +z. */
  readonly sourceYawRad: number;
  /** Free geometries, materials, textures and skeletons. */
  dispose(): void;
}

/** Moves and flattens a mesh along the figure's forward axis, e.g. an overlay that sticks out. */
export interface DepthFix {
  /** Start of the mesh name. */
  mesh: string;
  /** Shift of the rear face of the mesh, metres at the scaled height; negative is backwards. */
  shiftM: number;
  /** Factor on the depth of the mesh in front of its rear face; default 1. */
  flatten?: number;
}

/** Recolouring of a figure, e.g. to tell a stand-in apart from the file it reuses. */
export interface CharacterTint {
  /** Linear RGB factors on textured materials; above 1 lifts a dark texture. */
  body: readonly [number, number, number];
  /** sRGB colour of untextured self-lit parts such as eyes; unchanged if omitted. */
  glow?: number;
}

/** Apply a tint to every material below object; textured and self-lit parts only. */
export function tintCharacter(object: Object3D, tint: CharacterTint): void {
  object.traverse((child) => {
    if (!isMesh(child)) return;
    for (const material of materialsOf(child)) {
      const standard = material as MeshStandardMaterial;
      if (standard.isMeshStandardMaterial !== true) continue;
      if (standard.map) standard.color.setRGB(...tint.body);
      else if (tint.glow !== undefined && standard.emissive.getHex() !== 0) {
        standard.emissive.setHex(tint.glow);
        standard.color.setHex(tint.glow);
      }
    }
  });
}

/** Limits applied to file materials so figures sit in the scene's daylight. */
const MATERIAL_LIMITS = {
  /** Emissive maps of a lit surface are capped to this intensity. */
  texturedEmissiveMax: 0.25,
  roughnessMin: 0.55,
};

function isMesh(object: Object3D): object is Mesh {
  return (object as Mesh).isMesh === true;
}

function isSkinned(object: Object3D): object is SkinnedMesh {
  return (object as SkinnedMesh).isSkinnedMesh === true;
}

function materialsOf(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

function texturesOf(material: Material): Texture[] {
  return Object.values(material).filter(
    (value): value is Texture => (value as Texture | null)?.isTexture === true,
  );
}

/**
 * Free materials and their textures, except materials flagged `userData.shared`: those belong
 * to many figures (the grey of the intro extras, cinematic/extras.ts) and outlive this one.
 */
export function releaseMaterials(materials: Iterable<Material>): void {
  const textures = new Set<Texture>();
  for (const material of materials) {
    if (material.userData.shared === true) continue;
    for (const texture of texturesOf(material)) textures.add(texture);
    material.dispose();
  }
  for (const texture of textures) {
    texture.dispose();
    (texture.image as { close?: () => void } | null)?.close?.();
  }
}

/** Tone down self-lit albedo copies, mirror-like speculars and untextured full metal. */
function correctMaterial(material: Material): void {
  const standard = material as MeshStandardMaterial;
  if (standard.isMeshStandardMaterial !== true) return;
  if (standard.emissiveMap && standard.map) {
    standard.emissiveIntensity = Math.min(
      standard.emissiveIntensity,
      MATERIAL_LIMITS.texturedEmissiveMax,
    );
  }
  // A textured surface that is metal all over has no diffuse part: the sun cannot shade it.
  if (standard.map && !standard.metalnessMap) standard.metalness = 0;
  if (standard.map && !standard.roughnessMap) {
    standard.roughness = Math.max(standard.roughness, MATERIAL_LIMITS.roughnessMin);
  }
}

/** Horizontal direction from the ankles to the toes, as a yaw; 0 if the feet are unknown. */
function measureYaw(joints: Partial<Record<JointKey, Bone>>): number {
  const direction = new Vector3();
  const from = new Vector3();
  const to = new Vector3();
  for (const side of ['left', 'right'] as const) {
    const foot = joints[`${side}Foot`];
    const toe = joints[`${side}Toe`];
    if (!foot || !toe) continue;
    direction.add(toe.getWorldPosition(to).sub(foot.getWorldPosition(from)));
  }
  direction.y = 0;
  return direction.length() > 1e-6 ? Math.atan2(direction.x, direction.z) : 0;
}

/**
 * Geometry space to character space for a mesh in its loaded pose. A skinned mesh is taken as
 * rigid on the joint of its first vertex, which holds for small overlays such as eyes.
 */
function geometryToCharacter(mesh: Mesh): Matrix4 {
  if (!isSkinned(mesh)) return mesh.matrixWorld.clone();
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  let joint = 0;
  let best = -1;
  for (let k = 0; k < 4; k += 1) {
    const weight = skinWeight.getComponent(0, k);
    if (weight > best) {
      best = weight;
      joint = skinIndex.getComponent(0, k);
    }
  }
  return mesh.skeleton.bones[joint].matrixWorld
    .clone()
    .multiply(mesh.skeleton.boneInverses[joint])
    .multiply(mesh.bindMatrix);
}

/** Apply a depth fix to the vertices of a mesh; the figure must be normalised and unposed. */
export function applyDepthFix(mesh: Mesh, fix: DepthFix): void {
  const toCharacter = geometryToCharacter(mesh);
  const toGeometry = toCharacter.clone().invert();
  const position = mesh.geometry.attributes.position;
  const points: Vector3[] = [];
  let rear = Infinity;
  for (let i = 0; i < position.count; i += 1) {
    const point = new Vector3().fromBufferAttribute(position, i).applyMatrix4(toCharacter);
    rear = Math.min(rear, point.z);
    points.push(point);
  }
  points.forEach((point, i) => {
    point.z = rear + fix.shiftM + (point.z - rear) * (fix.flatten ?? 1);
    point.applyMatrix4(toGeometry);
    position.setXYZ(i, point.x, point.y, point.z);
  });
  position.needsUpdate = true;
}

/** Bytes of each character file, fetched once: player, NPCs and intro share the Builder file. */
const fileCache = new Map<string, Promise<ArrayBuffer>>();

/** The bytes of a character file; every figure built from the same URL shares one download. */
export function fetchCharacterFile(url: string): Promise<ArrayBuffer> {
  let file = fileCache.get(url);
  if (!file) {
    file = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
      return response.arrayBuffer();
    });
    file.catch(() => fileCache.delete(url));
    fileCache.set(url, file);
  }
  return file;
}

/**
 * Load a rigged glTF figure and normalise it to heightM: feet on y = 0, hips over the origin,
 * looking towards +z. Axes and scale are measured on the skinned rest pose, not assumed.
 */
export async function loadCharacterModel(
  url: string,
  heightM: number,
  depthFixes: readonly DepthFix[] = [],
): Promise<CharacterModel> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(
    await fetchCharacterFile(url),
    url.slice(0, url.lastIndexOf('/') + 1),
  );
  const scene = gltf.scene;
  const meshes: Mesh[] = [];
  scene.traverse((child) => {
    if (isMesh(child)) meshes.push(child);
  });
  const bones = meshes.find(isSkinned)?.skeleton.bones ?? [];
  const names = findJoints(bones.map((bone) => bone.name));
  const joints: Partial<Record<JointKey, Bone>> = {};
  for (const [key, name] of Object.entries(names)) {
    joints[key as JointKey] = bones.find((bone) => bone.name === name);
  }

  scene.updateMatrixWorld(true);
  const sourceYawRad = measureYaw(joints);
  const box = new Box3().setFromObject(scene, true);
  const sourceHeight = box.max.y - box.min.y;
  if (!(sourceHeight > 1e-6)) throw new Error(`Model ${url} has no visible extent`);
  scene.rotation.y -= sourceYawRad;
  scene.scale.multiplyScalar(heightM / sourceHeight);
  scene.updateMatrixWorld(true);
  box.setFromObject(scene, true);
  const centre = joints.hips?.getWorldPosition(new Vector3()) ?? box.getCenter(new Vector3());
  scene.position.x -= centre.x;
  scene.position.y -= box.min.y;
  scene.position.z -= centre.z;

  for (const mesh of meshes) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Bounds of a skinned mesh are those of the bind pose; never cull the animated figure.
    mesh.frustumCulled = false;
    for (const material of materialsOf(mesh)) correctMaterial(material);
  }
  const object = new Group();
  object.add(scene);
  object.updateMatrixWorld(true);
  for (const fix of depthFixes) {
    for (const mesh of meshes) if (mesh.name.startsWith(fix.mesh)) applyDepthFix(mesh, fix);
  }

  return {
    object,
    scene,
    clips: gltf.animations,
    joints,
    bones,
    sourceHeight,
    sourceYawRad,
    dispose(): void {
      object.removeFromParent();
      const materials = new Set<Material>();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        if (isSkinned(mesh)) mesh.skeleton.dispose();
        for (const material of materialsOf(mesh)) materials.add(material);
      }
      releaseMaterials(materials);
    },
  };
}
