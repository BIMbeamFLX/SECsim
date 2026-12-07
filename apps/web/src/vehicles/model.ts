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
  Color,
  Euler,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Raycaster,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  type Material,
  type Texture,
} from 'three';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addDistanceCull, cullLod, isSimpleShown } from '../render/distanceCull';
import { simplifyGeometry } from '../render/simplify';
import { SCOOTER } from './config';
import { withArt2d } from '../art2d';
import {
  BITCOIN_ORANGE,
  drawBitcoinLogo,
  drawPlate,
  paintPlate,
  SCOOTER_PLATE_ART,
} from './logo';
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
  /** Middle of the left handlebar grip; the right one is mirrored. */
  grip: { x: -0.35, y: 0.46, z: 0.32 },
  /** Where the left foot stands on the footboard (the height is measured); mirrored. */
  foot: { x: -0.17, z: 0.13 },
  /** The centre stand: everything below maxY between these x. */
  stand: { minX: 0.12, maxX: 0.27, maxY: -0.57 },
} as const;

/** Names of the objects a scooter instance exposes. */
export const SCOOTER_NODES = {
  body: 'body',
  steer: 'steer',
  frontWheel: 'front-wheel',
  rearWheel: 'rear-wheel',
  seat: 'seat',
  stand: 'stand',
  gripLeft: 'grip-left',
  gripRight: 'grip-right',
  footLeft: 'foot-left',
  footRight: 'foot-right',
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
  /** Number of decals that found their surface (four logos and the plate). */
  readonly decalCount: number;
  /** Clone the scooter, optionally using its lighter body on a dedicated shadow layer. */
  instantiate(shadowLayer?: number): Group;
  dispose(): void;
}

/** Parts cut from the source mesh; 'wheel' triangles are dropped, clean wheels replace them. */
type PartName = 'body' | 'handlebar' | 'fork' | 'stand' | 'wheel';
const PART_NAMES: readonly PartName[] = ['body', 'handlebar', 'fork', 'stand', 'wheel'];
type MeshParts = Record<Exclude<PartName, 'wheel'>, Mesh | null> & {
  frontWheel: Mesh | null;
  rearWheel: Mesh | null;
};

interface Layout {
  frontAxle: Vector3;
  rearAxle: Vector3;
  frontRadius: number;
  rearRadius: number;
  steerPivot: Vector3;
  steerAxis: Vector3;
  seat: Vector3;
  /** Left grip and left foot rest; the right ones are mirrored in x. */
  grip: Vector3;
  foot: Vector3;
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

const TYRE_COLOUR = new Color(0x17171a);
const WHITEWALL_COLOUR = new Color(0xece6d8);
const RIM_COLOUR = new Color(0x9aa0a8);
const HUB_COLOUR = new Color(0x6f747c);

/** Give every vertex of a geometry a colour picked by its position. */
function paint(geometry: BufferGeometry, pick: (x: number, y: number, z: number) => Color): void {
  const position = geometry.getAttribute('position');
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    pick(position.getX(i), position.getY(i), position.getZ(i)).toArray(colours, i * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
}

/**
 * A round wheel about the x axis, centred on the origin: tyre with a white wall, rim, hub and
 * five bolts per side that make the rotation visible. Colours are vertex colours.
 */
export function createWheelGeometry(radius: number, halfWidth: number): BufferGeometry {
  const tube = Math.min(halfWidth, radius * 0.3);
  const ring = radius - tube;
  const tyre = new TorusGeometry(ring, tube, 16, 40).rotateY(Math.PI / 2);
  paint(tyre, (x, y, z) => {
    const r = Math.hypot(y, z);
    const wall = r < ring - tube * 0.2 && r > ring - tube * 0.8 && Math.abs(x) > tube * 0.5;
    return wall ? WHITEWALL_COLOUR : TYRE_COLOUR;
  });
  const rimRadius = ring - tube * 0.45;
  const rim = new CylinderGeometry(rimRadius, rimRadius, tube * 1.3, 28).rotateZ(Math.PI / 2);
  paint(rim, () => RIM_COLOUR);
  const hub = new CylinderGeometry(rimRadius * 0.38, rimRadius * 0.38, tube * 1.7, 16);
  hub.rotateZ(Math.PI / 2);
  paint(hub, () => HUB_COLOUR);
  const pieces = [tyre, rim, hub];
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const bolt = new CylinderGeometry(rimRadius * 0.11, rimRadius * 0.11, tube * 1.5, 8);
    bolt.rotateZ(Math.PI / 2);
    bolt.translate(0, Math.cos(angle) * rimRadius * 0.66, Math.sin(angle) * rimRadius * 0.66);
    paint(bolt, () => HUB_COLOUR);
    pieces.push(bolt);
  }
  const flat = pieces.map((piece) => piece.toNonIndexed());
  const merged = mergeGeometries(flat);
  for (const piece of [...pieces, ...flat]) piece.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/** Whether a triangle belongs to a wheel disc: its centroid or two of its corners lie in it. */
export function isWheelTriangle(
  corners: readonly (readonly [number, number, number])[],
  centroid: readonly [number, number, number],
  axle: { y: number; z: number },
  radius: number,
  halfWidth: number,
): boolean {
  const inside = ([x, y, z]: readonly [number, number, number]): boolean =>
    Math.abs(x) <= halfWidth && Math.hypot(y - axle.y, z - axle.z) <= radius * 1.03;
  if (inside(centroid)) return true;
  return corners.filter(inside).length >= 2;
}

/** Arrange the part meshes under pivots: steering, front wheel, rear wheel, seat. */
function assemble(parts: MeshParts, layout: Layout): Group {
  const root = new Group();
  root.name = 'scooter';
  if (parts.body) {
    parts.body.name = SCOOTER_NODES.body;
    root.add(parts.body);
  }
  const rear = new Group();
  rear.name = SCOOTER_NODES.rearWheel;
  rear.position.copy(layout.rearAxle);
  if (parts.rearWheel) rear.add(parts.rearWheel);
  if (parts.stand) {
    parts.stand.name = SCOOTER_NODES.stand;
    root.add(parts.stand);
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
  if (parts.frontWheel) front.add(parts.frontWheel);
  steer.add(front);
  for (const side of [1, -1]) {
    const grip = new Object3D();
    grip.name = side > 0 ? SCOOTER_NODES.gripLeft : SCOOTER_NODES.gripRight;
    grip.position.set(layout.grip.x * side, layout.grip.y, layout.grip.z).sub(layout.steerPivot);
    steer.add(grip);
    const foot = new Object3D();
    foot.name = side > 0 ? SCOOTER_NODES.footLeft : SCOOTER_NODES.footRight;
    foot.position.set(layout.foot.x * side, layout.foot.y, layout.foot.z);
    root.add(foot);
  }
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
  geometries: { dispose(): void }[];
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
  const point = (x: number, y: number, z = 0): Vector3 =>
    new Vector3(x, y, z).applyMatrix4(toVehicle);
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
    grip: point(SOURCE.grip.x, SOURCE.grip.y, SOURCE.grip.z),
    foot: point(SOURCE.foot.x, SOURCE.groundY + 0.5, SOURCE.foot.z),
  };

  const positions = baked.getAttribute('position').array;
  const index = baked.index.array;
  const components = connectedComponents(positions, index, 1e-5);
  const tyreHalfWidth = SOURCE.tyreHalfWidth * scale;
  const handlebarMinY = (SOURCE.handlebarMinY - SOURCE.groundY) * scale;
  const standMaxY = (SOURCE.stand.maxY - SOURCE.groundY) * scale;
  const standNear = point(SOURCE.stand.minX, 0).z;
  const standFar = point(SOURCE.stand.maxX, 0).z;
  const split = partitionTriangles<PartName>(
    positions,
    index,
    PART_NAMES,
    (triangle, corners, centroid) => {
      const detached = components.ofTriangle[triangle] !== 0 && centroid[2] > 0;
      const axle = detached ? frontAxle : rearAxle;
      const radius = detached ? layout.frontRadius : layout.rearRadius;
      if (isWheelTriangle(corners, centroid, axle, radius, tyreHalfWidth)) return 'wheel';
      if (detached) return 'fork';
      if (centroid[1] > handlebarMinY && centroid[2] > 0) return 'handlebar';
      const underBody = centroid[1] < standMaxY && centroid[2] < standNear;
      if (underBody && centroid[2] > standFar) return 'stand';
      return 'body';
    },
  );

  const material = source.material as Material;
  const geometries: { dispose(): void }[] = [];
  const cut = (name: PartName): Mesh | null => {
    if (split[name].length === 0) return null;
    const geometry = extractPart(baked, split[name]);
    geometries.push(geometry);
    return enableShadows(new Mesh(geometry, material));
  };
  const wheelMaterial = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.15,
  });
  geometries.push(wheelMaterial);
  const wheel = (radius: number): Mesh => {
    const geometry = createWheelGeometry(radius, tyreHalfWidth);
    geometries.push(geometry);
    return enableShadows(new Mesh(geometry, wheelMaterial));
  };
  const parts: MeshParts = {
    body: cut('body'),
    handlebar: cut('handlebar'),
    fork: cut('fork'),
    stand: cut('stand'),
    frontWheel: wheel(layout.frontRadius),
    rearWheel: wheel(layout.rearRadius),
  };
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
    for (const side of [1, -1]) {
      const from = new Vector3(layout.foot.x * side, layout.foot.y, layout.foot.z);
      down.set(from, down.ray.direction);
      const floor = down.intersectObject(parts.body, false)[0];
      const name = side > 0 ? SCOOTER_NODES.footLeft : SCOOTER_NODES.footRight;
      const node = root.getObjectByName(name);
      if (node) node.position.y = floor ? floor.point.y : 0.25;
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
    grip: new Vector3(0.28, 0.95, half - 0.2),
    foot: new Vector3(0.14, 0.28, 0.1),
  };
  const bodyGeometry = new BoxGeometry(0.5, 0.5, 1.5).translate(0, 0.53, 0);
  const wheelGeometry = new CylinderGeometry(radius, radius, 0.1, 20).rotateZ(Math.PI / 2);
  const bodyMaterial = new MeshStandardMaterial({ color: BITCOIN_ORANGE, roughness: 0.5 });
  const wheelMaterial = new MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.9 });
  const wheel = (): Mesh => enableShadows(new Mesh(wheelGeometry, wheelMaterial));
  const root = assemble(
    {
      body: enableShadows(new Mesh(bodyGeometry, bodyMaterial)),
      handlebar: null,
      fork: null,
      stand: null,
      frontWheel: wheel(),
      rearWheel: wheel(),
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
    roughness: 0.6,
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

/** Drop the triangles of a non-indexed geometry whose face normal turns away from facing. */
export function keepFacing(geometry: BufferGeometry, facing: Vector3, minDot: number): void {
  const names = Object.keys(geometry.attributes);
  const position = geometry.getAttribute('position');
  const kept: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let i = 0; i + 2 < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1).sub(a);
    c.fromBufferAttribute(position, i + 2).sub(a);
    if (b.cross(c).normalize().dot(facing) >= minDot) kept.push(i, i + 1, i + 2);
  }
  for (const name of names) {
    const attribute = geometry.getAttribute(name);
    const size = attribute.itemSize;
    const data = new Float32Array(kept.length * size);
    kept.forEach((old, i) => {
      for (let k = 0; k < size; k += 1) data[i * size + k] = attribute.getComponent(old, k);
    });
    geometry.setAttribute(name, new BufferAttribute(data, size));
  }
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
  const geometry = new DecalGeometry(body, centre.point, orientation, size);
  keepFacing(geometry, facing, SCOOTER.decal.minFacing);
  const mesh = new Mesh(geometry, spec.material);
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
  // The painted plate replaces the plain one once it has loaded (ORDERS-b3.md A1).
  void withArt2d(SCOOTER_PLATE_ART, (_url, image) => {
    const canvas = plateTexture.image as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    paintPlate(ctx, canvas.width, canvas.height, '21M', image);
    plateTexture.needsUpdate = true;
  });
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
      origin: new Vector3(0, cfg.frontLogoHeightM, 2),
      direction: new Vector3(0, 0, -1),
      width: cfg.frontLogoM,
      height: cfg.frontLogoM,
      followSurface: 0.8,
      material: logoMaterial,
    },
    {
      name: 'logo-rear',
      origin: new Vector3(0, cfg.rearLogoHeightM, -2),
      direction: new Vector3(0, 0, 1),
      width: cfg.rearLogoM,
      height: cfg.rearLogoM,
      followSurface: 0.8,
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

const scooterFiles = new Map<string, Promise<ArrayBuffer>>();

/** The bytes of a scooter file; the intro and the game share one download per URL. */
export function fetchScooterFile(url: string): Promise<ArrayBuffer> {
  let file = scooterFiles.get(url);
  if (!file) {
    file = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
      return response.arrayBuffer();
    });
    file.catch(() => scooterFiles.delete(url));
    scooterFiles.set(url, file);
  }
  return file;
}

/** Load the scooter model from url; falls back to a box and reports why if that fails. */
export async function loadScooterModel(url: string): Promise<ScooterModel> {
  const disposables: { dispose(): void }[] = [];
  let root: Group;
  let layout: Layout;
  let error: string | null = null;
  try {
    const gltf = await new GLTFLoader().parseAsync(
      await fetchScooterFile(url),
      url.slice(0, url.lastIndexOf('/') + 1),
    );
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
  const body = root.getObjectByName(SCOOTER_NODES.body);
  const fullBody = body instanceof Mesh ? body.geometry : null;
  // All parked and ridden copies share these two index buffers and the same paint.
  const distantBody = fullBody && error === null
    ? await simplifyGeometry(fullBody, { ratio: 0.2, error: 0.008, permissive: true }).catch(() => null)
    : null;
  if (distantBody) disposables.push(distantBody);

  return {
    template: root,
    fallback: error !== null,
    error,
    steerAxis: layout.steerAxis,
    frontRadiusM: layout.frontRadius,
    rearRadiusM: layout.rearRadius,
    decalCount: decals.count,
    instantiate(shadowLayer?: number): Group {
      const object = root.clone(true);
      addDistanceCull(object, SCOOTER.cullDistanceM);
      const body = object.getObjectByName(SCOOTER_NODES.body);
      const lod = cullLod(object);
      if (lod && body instanceof Mesh && distantBody && fullBody) {
        if (shadowLayer !== undefined) {
          const caster = new Mesh(distantBody, body.material);
          caster.name = 'scooter-body-shadow';
          caster.layers.set(shadowLayer);
          caster.castShadow = true;
          body.castShadow = false;
          body.add(caster);
        }
        lod.sizeM = SCOOTER.lengthM;
        lod.onScreenSize = (px) => {
          body.geometry = isSimpleShown(px, 60, body.geometry === distantBody) ? distantBody : fullBody;
        };
      }
      return object;
    },
    dispose(): void {
      for (const item of disposables) item.dispose();
    },
  };
}
