/**
 * Scooter model: loads the glTF, bakes it into the vehicle frame (origin on the ground between
 * the wheels, +z forward, +y up, metres), cuts out the parts that move and adds the decals.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  Euler,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Raycaster,
  SRGBColorSpace,
  Vector3,
  type Material,
  type Texture,
} from 'three';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SCOOTER } from './config';
import { BITCOIN_ORANGE, drawBitcoinLogo, drawPlate } from './logo';
import { connectedComponents, partitionTriangles } from './split';

/**
 * Measurements of scooter.glb in its own units (x: rear, y: up, z: left of the rider).
 * Taken from the mesh: circle fits through the tyre treads, extents of the two components.
 */
const SOURCE = {
  frontAxle: { x: -0.75, y: -0.455, radius: 0.249 },
  rearAxle: { x: 0.64, y: -0.44, radius: 0.26 },
  /** Height of the wheel contact points. */
  groundY: -0.7,
  /** Half width of the tyres plus a margin. */
  tyreHalfWidth: 0.066,
  /** The handlebar unit is everything above this height in the front half. */
  handlebarMinY: 0.325,
  /** Two points on the steering axis: at the handlebar and near the front axle. */
  steerTop: { x: -0.42, y: 0.33 },
  steerBottom: { x: -0.72, y: -0.45 },
  /** Where the rider sits. */
  seatX: 0.2,
} as const;

/** Names of the objects a scooter instance exposes. */
export const SCOOTER_NODES = {
  body: 'body',
  steer: 'steer',
  frontWheel: 'front-wheel',
  rearWheel: 'rear-wheel',
  seat: 'seat',
} as const;

/** Shared model all scooter instances are cloned from. */
export interface ScooterModel {
  /** Template object; clone it with instantiate(). */
  readonly template: Group;
  /** True if the glTF could not be loaded and a box stands in. */
  readonly fallback: boolean;
  /** Why the fallback is used, or null. */
  readonly error: string | null;
  /** Unit vector of the steering axis in the vehicle frame, pointing up. */
  readonly steerAxis: Vector3;
  readonly frontRadiusM: number;
  readonly rearRadiusM: number;
  /** Number of decals that found their surface (logos and plate). */
  readonly decalCount: number;
  /** A new scooter object sharing geometry and materials with the template. */
  instantiate(): Group;
  dispose(): void;
}

type PartName = 'body' | 'handlebar' | 'fork' | 'frontWheel' | 'rearWheel';
const PART_NAMES: readonly PartName[] = ['body', 'handlebar', 'fork', 'frontWheel', 'rearWheel'];

interface Layout {
  frontAxle: Vector3;
  rearAxle: Vector3;
  frontRadius: number;
  rearRadius: number;
  steerPivot: Vector3;
  steerAxis: Vector3;
  seat: Vector3;
}

/** Copy the triangles of one part into a geometry of its own. */
function extractPart(source: BufferGeometry, indices: readonly number[]): BufferGeometry {
  const remap = new Map<number, number>();
  const order: number[] = [];
  const index = indices.map((old) => {
    let id = remap.get(old);
    if (id === undefined) {
      id = order.length;
      remap.set(old, id);
      order.push(old);
    }
    return id;
  });
  const geometry = new BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const attribute = source.getAttribute(name);
    if (!attribute) continue;
    const size = attribute.itemSize;
    const data = new Float32Array(order.length * size);
    order.forEach((old, i) => {
      for (let k = 0; k < size; k += 1) data[i * size + k] = attribute.getComponent(old, k);
    });
    geometry.setAttribute(name, new BufferAttribute(data, size));
  }
  geometry.setIndex(index);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function enableShadows(mesh: Mesh): Mesh {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Arrange the part meshes under pivots: steering, front wheel, rear wheel, seat. */
function assemble(parts: Record<PartName, Mesh | null>, layout: Layout): Group {
  const root = new Group();
  root.name = 'scooter';
  if (parts.body) {
    parts.body.name = SCOOTER_NODES.body;
    root.add(parts.body);
  }
  const rear = new Group();
  rear.name = SCOOTER_NODES.rearWheel;
  rear.position.copy(layout.rearAxle);
  if (parts.rearWheel) {
    parts.rearWheel.position.copy(layout.rearAxle).negate();
    rear.add(parts.rearWheel);
  }
  const steer = new Group();
  steer.name = SCOOTER_NODES.steer;
  steer.position.copy(layout.steerPivot);
  for (const mesh of [parts.fork, parts.handlebar]) {
    if (!mesh) continue;
    mesh.position.copy(layout.steerPivot).negate();
    steer.add(mesh);
  }
  const front = new Group();
  front.name = SCOOTER_NODES.frontWheel;
  front.position.copy(layout.frontAxle).sub(layout.steerPivot);
  if (parts.frontWheel) {
    parts.frontWheel.position.copy(layout.frontAxle).negate();
    front.add(parts.frontWheel);
  }
  steer.add(front);
  const seat = new Object3D();
  seat.name = SCOOTER_NODES.seat;
  seat.position.copy(layout.seat);
  root.add(rear, steer, seat);
  root.updateMatrixWorld(true);
  return root;
}

/** Bake the source mesh into the vehicle frame and cut it into parts. */
function buildFromMesh(source: Mesh): {
  root: Group;
  layout: Layout;
  geometries: BufferGeometry[];
} {
  source.updateWorldMatrix(true, false);
  const baked = source.geometry.clone().applyMatrix4(source.matrixWorld);
  baked.computeBoundingBox();
  const box = baked.boundingBox;
  if (!box || !baked.index) throw new Error('scooter mesh has no index or no extent');
  const scale = SCOOTER.lengthM / (box.max.x - box.min.x);
  const midX = (SOURCE.frontAxle.x + SOURCE.rearAxle.x) / 2;
  const lift = -SOURCE.groundY * scale;
  const shift = midX * scale;
  const toVehicle = new Matrix4();
  toVehicle.set(0, 0, scale, 0, 0, scale, 0, lift, -scale, 0, 0, shift, 0, 0, 0, 1);
  baked.applyMatrix4(toVehicle);
  const point = (x: number, y: number): Vector3 => new Vector3(x, y, 0).applyMatrix4(toVehicle);
  const frontAxle = point(SOURCE.frontAxle.x, SOURCE.frontAxle.y);
  const rearAxle = point(SOURCE.rearAxle.x, SOURCE.rearAxle.y);
  const steerTop = point(SOURCE.steerTop.x, SOURCE.steerTop.y);
  const steerBottom = point(SOURCE.steerBottom.x, SOURCE.steerBottom.y);
  const layout: Layout = {
    frontAxle,
    rearAxle,
    frontRadius: SOURCE.frontAxle.radius * scale,
    rearRadius: SOURCE.rearAxle.radius * scale,
    steerPivot: steerTop.clone().lerp(steerBottom, 0.5),
    steerAxis: steerTop.clone().sub(steerBottom).normalize(),
    seat: point(SOURCE.seatX, 0.16),
  };

  const positions = baked.getAttribute('position').array;
  const index = baked.index.array;
  const components = connectedComponents(positions, index, 1e-5);
  const tyreHalfWidth = SOURCE.tyreHalfWidth * scale;
  const handlebarMinY = (SOURCE.handlebarMinY - SOURCE.groundY) * scale;
  const inWheel = (
    corners: readonly [number, number, number][],
    axle: Vector3,
    radius: number,
  ): boolean =>
    corners.every(
      ([x, y, z]) =>
        Math.abs(x) <= tyreHalfWidth && Math.hypot(y - axle.y, z - axle.z) <= radius * 1.03,
    );
  const split = partitionTriangles<PartName>(
    positions,
    index,
    PART_NAMES,
    (triangle, corners, centroid) => {
      const detached = components.ofTriangle[triangle] !== 0 && centroid[2] > 0;
      if (detached) {
        return inWheel(corners, frontAxle, layout.frontRadius) ? 'frontWheel' : 'fork';
      }
      if (inWheel(corners, rearAxle, layout.rearRadius)) return 'rearWheel';
      if (centroid[1] > handlebarMinY && centroid[2] > 0) return 'handlebar';
      return 'body';
    },
  );

  const material = source.material as Material;
  const geometries: BufferGeometry[] = [];
  const parts = Object.fromEntries(
    PART_NAMES.map((name) => {
      if (split[name].length === 0) return [name, null];
      const geometry = extractPart(baked, split[name]);
      geometries.push(geometry);
      return [name, enableShadows(new Mesh(geometry, material))];
    }),
  ) as Record<PartName, Mesh | null>;
  baked.dispose();

  const root = assemble(parts, layout);
  if (parts.body) {
    const down = new Raycaster(
      new Vector3(0, 3, layout.seat.z),
      new Vector3(0, -1, 0),
      0,
      4,
    );
    const hit = down.intersectObject(parts.body, false)[0];
    if (hit) {
      layout.seat.y = hit.point.y;
      root.getObjectByName(SCOOTER_NODES.seat)?.position.copy(layout.seat);
    }
  }
  return { root, layout, geometries };
}

/** Stand-in when the model file is missing: an orange box on two wheels. */
function buildFallback(): { root: Group; layout: Layout; disposables: { dispose(): void }[] } {
  const half = SCOOTER.wheelbaseM / 2;
  const radius = 0.22;
  const layout: Layout = {
    frontAxle: new Vector3(0, radius, half),
    rearAxle: new Vector3(0, radius, -half),
    frontRadius: radius,
    rearRadius: radius,
    steerPivot: new Vector3(0, 0.55, half - 0.1),
    steerAxis: new Vector3(0, 1, 0),
    seat: new Vector3(0, 0.78, -0.2),
  };
  const bodyGeometry = new BoxGeometry(0.5, 0.5, 1.5).translate(0, 0.53, 0);
  const wheelGeometry = new CylinderGeometry(radius, radius, 0.1, 20).rotateZ(Math.PI / 2);
  const bodyMaterial = new MeshStandardMaterial({ color: BITCOIN_ORANGE, roughness: 0.5 });
  const wheelMaterial = new MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.9 });
  const wheel = (axle: Vector3): Mesh => {
    const mesh = enableShadows(new Mesh(wheelGeometry, wheelMaterial));
    mesh.position.copy(axle);
    return mesh;
  };
  const root = assemble(
    {
      body: enableShadows(new Mesh(bodyGeometry, bodyMaterial)),
      handlebar: null,
      fork: null,
      frontWheel: wheel(layout.frontAxle),
      rearWheel: wheel(layout.rearAxle),
    },
    layout,
  );
  return { root, layout, disposables: [bodyGeometry, wheelGeometry, bodyMaterial, wheelMaterial] };
}

function canvasTexture(
  width: number,
  height: number,
  draw: (canvas: HTMLCanvasElement) => void,
): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function decalMaterial(map: Texture): MeshStandardMaterial {
  return new MeshStandardMaterial({
    map,
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    roughness: 0.28,
    metalness: 0,
  });
}

interface DecalSpec {
  name: string;
  /** Start and direction of the ray that finds the surface, vehicle frame. */
  origin: Vector3;
  direction: Vector3;
  /** Width and height on the surface, metres. */
  width: number;
  height: number;
  /** 0 projects along the ray, 1 along the surface normal. */
  followSurface: number;
  material: MeshStandardMaterial;
}

/** Project one decal onto the body where the ray hits it; null if the ray misses. */
function projectDecal(body: Mesh, spec: DecalSpec): Mesh | null {
  const raycaster = new Raycaster();
  const direction = spec.direction.clone().normalize();
  const side = new Vector3(0, 1, 0).cross(direction).normalize();
  const up = direction.clone().cross(side).normalize();
  const cast = (du: number, dv: number): { point: Vector3; normal: Vector3 } | null => {
    const origin = spec.origin.clone().addScaledVector(side, du).addScaledVector(up, dv);
    raycaster.set(origin, direction);
    const hit = raycaster.intersectObject(body, false)[0];
    if (!hit?.face) return null;
    const normal = hit.face.normal.clone();
    if (normal.dot(direction) > 0) normal.negate();
    return { point: hit.point.clone(), normal };
  };
  const centre = cast(0, 0);
  if (!centre) return null;
  const normal = centre.normal.clone();
  const reach = Math.min(spec.width, spec.height) * 0.3;
  for (const [du, dv] of [
    [reach, 0],
    [-reach, 0],
    [0, reach],
    [0, -reach],
  ]) {
    const sample = cast(du, dv);
    if (sample && sample.point.distanceTo(centre.point) < reach * 3) normal.add(sample.normal);
  }
  normal.normalize();
  const facing = direction.clone().negate().lerp(normal, spec.followSurface).normalize();
  const helper = new Object3D();
  helper.position.copy(centre.point);
  helper.lookAt(centre.point.clone().add(facing));
  const orientation = new Euler().copy(helper.rotation);
  const size = new Vector3(spec.width, spec.height, SCOOTER.decal.depthM);
  const mesh = new Mesh(new DecalGeometry(body, centre.point, orientation, size), spec.material);
  mesh.name = spec.name;
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}

/** Add the Bitcoin signs and the number plate; returns what has to be disposed. */
function addDecals(root: Group): { count: number; disposables: { dispose(): void }[] } {
  const body = root.getObjectByName(SCOOTER_NODES.body);
  if (!(body instanceof Mesh)) return { count: 0, disposables: [] };
  root.updateMatrixWorld(true);
  const cfg = SCOOTER.decal;
  const logoTexture = canvasTexture(cfg.textureSize, cfg.textureSize, drawBitcoinLogo);
  const plateTexture = canvasTexture(
    cfg.textureSize,
    Math.round((cfg.textureSize * cfg.plateHeightM) / cfg.plateWidthM),
    (canvas) => drawPlate(canvas, '21M'),
  );
  const logoMaterial = decalMaterial(logoTexture);
  const plateMaterial = decalMaterial(plateTexture);
  plateMaterial.roughness = 0.45;
  const specs: DecalSpec[] = [
    {
      name: 'logo-left',
      origin: new Vector3(2, 0.6, -0.46),
      direction: new Vector3(-1, 0, 0),
      width: cfg.sideLogoM,
      height: cfg.sideLogoM,
      followSurface: 0.5,
      material: logoMaterial,
    },
    {
      name: 'logo-right',
      origin: new Vector3(-2, 0.6, -0.46),
      direction: new Vector3(1, 0, 0),
      width: cfg.sideLogoM,
      height: cfg.sideLogoM,
      followSurface: 0.5,
      material: logoMaterial,
    },
    {
      name: 'logo-front',
      origin: new Vector3(0, 0.77, 2),
      direction: new Vector3(0, 0, -1),
      width: cfg.frontLogoM,
      height: cfg.frontLogoM,
      followSurface: 0.6,
      material: logoMaterial,
    },
    {
      name: 'plate',
      origin: new Vector3(0, 0.37, -2),
      direction: new Vector3(0, 0, 1),
      width: cfg.plateWidthM,
      height: cfg.plateHeightM,
      followSurface: 1,
      material: plateMaterial,
    },
  ];
  const decals = new Group();
  decals.name = 'decals';
  const disposables: { dispose(): void }[] = [
    logoTexture,
    plateTexture,
    logoMaterial,
    plateMaterial,
  ];
  for (const spec of specs) {
    const mesh = projectDecal(body, spec);
    if (!mesh) continue;
    decals.add(mesh);
    disposables.push(mesh.geometry);
  }
  root.add(decals);
  return { count: decals.children.length, disposables };
}

/** Load the scooter model from url; falls back to a box and reports why if that fails. */
export async function loadScooterModel(url: string): Promise<ScooterModel> {
  const disposables: { dispose(): void }[] = [];
  let root: Group;
  let layout: Layout;
  let error: string | null = null;
  try {
    const gltf = await new GLTFLoader().loadAsync(url);
    const meshes: Mesh[] = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((object) => {
      if (object instanceof Mesh) meshes.push(object);
    });
    if (meshes.length === 0) throw new Error('no mesh in the file');
    const mesh = meshes[0];
    const built = buildFromMesh(mesh);
    root = built.root;
    layout = built.layout;
    const material = mesh.material as MeshStandardMaterial;
    disposables.push(...built.geometries, mesh.geometry, material);
    for (const texture of [material.map, material.emissiveMap, material.metalnessMap]) {
      if (texture) disposables.push(texture);
    }
  } catch (cause) {
    error = cause instanceof Error ? cause.message : String(cause);
    const built = buildFallback();
    root = built.root;
    layout = built.layout;
    disposables.push(...built.disposables);
  }
  const decals = addDecals(root);
  disposables.push(...decals.disposables);

  return {
    template: root,
    fallback: error !== null,
    error,
    steerAxis: layout.steerAxis,
    frontRadiusM: layout.frontRadius,
    rearRadiusM: layout.rearRadius,
    decalCount: decals.count,
    instantiate(): Group {
      return root.clone(true);
    },
    dispose(): void {
      for (const item of disposables) item.dispose();
    },
  };
}
