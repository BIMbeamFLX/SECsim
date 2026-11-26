/**
 * Far stand-ins: every plant model is rendered once from the side into an atlas, then drawn as
 * two crossed quads. One instanced mesh per world chunk, sorted by plant height so that small
 * plants can be cut off with distance.
 */
import {
  Box3,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  type Frustum,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
  Sphere,
  SRGBColorSpace,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Material,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { ChunkGroup, groupByChunk } from '../../chunks';
import type { PlantModel } from './plants';
import type { ScatterItems } from './scatter';

/** Cells per edge of the impostor atlas. */
export const IMPOSTOR_GRID = 8;

/** Billboard size of one model, metres at instance scale 1. */
export interface ImpostorFrame {
  width: number;
  height: number;
}

/** Baked side views of all plant models. */
export interface ImpostorAtlas {
  texture: Texture;
  frames: ImpostorFrame[];
  dispose(): void;
}

/** Billboard frame of a model from its bounding box. */
export function impostorFrame(geometry: BufferGeometry): ImpostorFrame {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new Box3();
  const reach = Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z, 0.1);
  return { width: reach * 2, height: Math.max(box.max.y, 0.1) };
}

/** Render every model's near mesh from the side into one atlas texture. */
export function bakeImpostors(
  renderer: WebGLRenderer,
  models: readonly PlantModel[],
  leafAtlas: Texture,
  cellPx: number,
): ImpostorAtlas {
  const size = cellPx * IMPOSTOR_GRID;
  const target = new WebGLRenderTarget(size, size, {
    depthBuffer: true,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
  });
  target.texture.name = 'vegetation-impostors';
  const material = new MeshBasicMaterial({
    map: leafAtlas,
    vertexColors: true,
    alphaTest: 0.35,
    side: DoubleSide,
  });
  const realMaterials = new Map<Texture, MeshBasicMaterial>();
  const materialOf = (model: PlantModel): MeshBasicMaterial => {
    if (!model.real) return material;
    let own = realMaterials.get(model.real.map);
    if (!own) {
      own = new MeshBasicMaterial({
        map: model.real.map,
        vertexColors: true,
        alphaTest: Math.min(model.real.info.alphaTest, 0.35),
        side: DoubleSide,
      });
      realMaterials.set(model.real.map, own);
    }
    return own;
  };
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, 0, 0.1, 200);
  const mesh = new Mesh(new BufferGeometry(), material);
  const placeholder = mesh.geometry;
  scene.add(mesh);

  const previousTarget = renderer.getRenderTarget();
  const previousClear = renderer.getClearColor(new Color());
  const previousAlpha = renderer.getClearAlpha();
  const previousAutoClear = renderer.autoClear;
  const viewport = renderer.getViewport(new Vector4());
  const scissor = renderer.getScissor(new Vector4());
  const scissorTest = renderer.getScissorTest();

  const frames: ImpostorFrame[] = [];
  renderer.setRenderTarget(target);
  renderer.autoClear = false;
  renderer.setScissorTest(false);
  renderer.setClearColor(0x2c4a22, 0);
  renderer.clear();
  renderer.setScissorTest(true);
  models.forEach((model, index) => {
    const near = model.lods[0];
    if (!near) {
      frames.push({ width: 0.1, height: 0.1 });
      return;
    }
    const frame = impostorFrame(near);
    frames.push(frame);
    const col = index % IMPOSTOR_GRID;
    const row = Math.floor(index / IMPOSTOR_GRID);
    renderer.setViewport(col * cellPx + 1, row * cellPx + 1, cellPx - 2, cellPx - 2);
    renderer.setScissor(col * cellPx, row * cellPx, cellPx, cellPx);
    renderer.setClearColor(meanColour(model), 0);
    renderer.clear();
    camera.left = -frame.width / 2;
    camera.right = frame.width / 2;
    camera.top = frame.height;
    camera.bottom = 0;
    camera.position.set(0, 0, 100);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    mesh.geometry = near;
    mesh.material = materialOf(model);
    renderer.render(scene, camera);
  });
  renderer.setRenderTarget(previousTarget);
  renderer.setViewport(viewport);
  renderer.setScissor(scissor);
  renderer.setScissorTest(scissorTest);
  renderer.setClearColor(previousClear, previousAlpha);
  renderer.autoClear = previousAutoClear;
  material.dispose();
  placeholder.dispose();
  for (const own of realMaterials.values()) own.dispose();

  return { texture: target.texture, frames, dispose: () => target.dispose() };
}

function meanColour(model: PlantModel): Color {
  if (model.real) {
    const [r, g, b] = model.real.info.colour;
    return new Color().setRGB(r, g, b, SRGBColorSpace).multiplyScalar(0.8);
  }
  const colours = model.lods[0].getAttribute('color');
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < colours.count; i += 1) {
    r += colours.getX(i);
    g += colours.getY(i);
    b += colours.getZ(i);
  }
  const n = Math.max(colours.count, 1);
  return new Color().setRGB((r / n) * 0.8, (g / n) * 0.8, (b / n) * 0.8);
}

/**
 * Unit quads, x and z in -0.5..0.5, y in 0..1, uv inset by one texel: two crossed ones, or
 * with `facing` a single one that the shader turns towards the camera (`aFace` 1).
 */
export function createImpostorGeometry(cellPx: number, facing = false): BufferGeometry {
  const inset = 1.5 / cellPx;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const axes = facing ? [[1, 0]] : [[1, 0], [0, 1]];
  for (const [ax, az] of axes) {
    const base = positions.length / 3;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const side = u - 0.5;
      positions.push(ax * side, v, az * side);
      const out = v > 0.5 ? 0.35 : 0.9;
      const length = Math.hypot(out, 1);
      normals.push((ax * side * 2 * out) / length, 1 / length, (az * side * 2 * out) / length);
      uvs.push(inset + u * (1 - 2 * inset), inset + v * (1 - 2 * inset));
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  const face = new Array<number>(positions.length / 3).fill(facing ? 1 : 0);
  geometry.setAttribute('aFace', new Float32BufferAttribute(face, 1));
  geometry.setIndex(indices);
  return geometry;
}

/** Chunked billboards of all plants. */
export interface ImpostorField {
  group: ChunkGroup;
  /**
   * Show the right chunks and cut small plants by distance; chunks beyond facingM draw one
   * camera-facing quad per plant instead of two crossed ones. Returns triangles in chunks shown.
   */
  update(
    camera: Vector3,
    nearM: number,
    farPerMetre: number,
    facingM?: number,
    frustum?: Frustum,
  ): number;
  dispose(): void;
}

interface ChunkInfo {
  mesh: InstancedMesh;
  /** Two crossed quads per plant, and the single camera-facing quad of the far level. */
  crossed: BufferGeometry;
  facing: BufferGeometry;
  /** The far level is shown. */
  far: boolean;
  /** Plant heights of the instances, descending. */
  heights: Float32Array;
}

/** Relative band around the distance at which a chunk changes between crossed and facing. */
export const FACING_HYSTERESIS = 0.08;

/** Whether a chunk at a distance draws the single camera-facing quads, with hysteresis. */
export function isFacingShown(distance: number, facingM: number, shown: boolean): boolean {
  return distance > facingM * (shown ? 1 - FACING_HYSTERESIS : 1 + FACING_HYSTERESIS);
}

/** Instances with at least this height are still drawn at a distance. */
export function countTallerThan(heightsDescending: Float32Array, minHeight: number): number {
  let lo = 0;
  let hi = heightsDescending.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (heightsDescending[mid] >= minHeight) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Build one instanced billboard mesh per chunk. */
export function createImpostorField(
  items: ScatterItems,
  frames: readonly ImpostorFrame[],
  material: Material,
  cellPx: number,
  chunkSize: number,
  maxDistance: number,
): ImpostorField {
  const group = new ChunkGroup({ name: 'vegetation-impostors', cullMarginM: 0 });
  const geometry = createImpostorGeometry(cellPx);
  const facingGeometry = createImpostorGeometry(cellPx, true);
  const infos = new Map<string, ChunkInfo>();
  const ids = Array.from({ length: items.count }, (_, i) => i);
  const matrix = new Matrix4();
  for (const bucket of groupByChunk(ids, (i) => ({ x: items.x[i], z: items.z[i] }), chunkSize)) {
    const heightOf = (i: number): number => frames[items.model[i]].height * items.scaleY[i];
    const sorted = [...bucket.items].sort((a, b) => heightOf(b) - heightOf(a) || a - b);
    const mesh = new InstancedMesh(geometry.clone(), material, sorted.length);
    mesh.name = `impostors-${bucket.key}`;
    const cells = new Float32Array(sorted.length);
    const colours = new Float32Array(sorted.length * 3);
    const heights = new Float32Array(sorted.length);
    const box = new Box3();
    sorted.forEach((i, n) => {
      const frame = frames[items.model[i]];
      const width = frame.width * items.scale[i];
      const height = heightOf(i);
      const cos = Math.cos(items.rot[i]);
      const sin = Math.sin(items.rot[i]);
      matrix.set(
        width * cos,
        0,
        width * sin,
        items.x[i],
        0,
        height,
        0,
        items.y[i],
        -width * sin,
        0,
        width * cos,
        items.z[i],
        0,
        0,
        0,
        1,
      );
      mesh.setMatrixAt(n, matrix);
      cells[n] = items.model[i];
      colours.set(items.tint.subarray(i * 3, i * 3 + 3), n * 3);
      heights[n] = height;
      box.expandByPoint(new Vector3(items.x[i] - width, items.y[i], items.z[i] - width));
      box.expandByPoint(new Vector3(items.x[i] + width, items.y[i] + height, items.z[i] + width));
    });
    mesh.instanceColor = new InstancedBufferAttribute(colours, 3);
    const cellAttribute = new InstancedBufferAttribute(cells, 1);
    mesh.geometry.setAttribute('aCell', cellAttribute);
    mesh.geometry.boundingBox = box.clone();
    mesh.geometry.boundingSphere = box.getBoundingSphere(new Sphere());
    // The far level shares the instance buffers; only the quad differs.
    const facing = facingGeometry.clone();
    facing.setAttribute('aCell', cellAttribute);
    facing.boundingBox = box.clone();
    facing.boundingSphere = mesh.geometry.boundingSphere.clone();
    mesh.boundingBox = box.clone();
    mesh.boundingSphere = mesh.geometry.boundingSphere.clone();
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    group.add(bucket.key, mesh, { bounds: box, maxDistance });
    infos.set(bucket.key, { mesh, heights, crossed: mesh.geometry, facing, far: false });
  }
  geometry.dispose();
  facingGeometry.dispose();

  return {
    group,
    update(camera, nearM, farPerMetre, facingM = Infinity, frustum = undefined) {
      // Billboards cast no shadows: chunks whose box is out of view are hidden.
      group.update(camera, frustum);
      let triangles = 0;
      for (const chunk of group.chunks) {
        if (chunk.active < 0) continue;
        const info = infos.get(chunk.key);
        if (!info) continue;
        const cut = chunk.distance > nearM * 1.15 ? chunk.distance / farPerMetre : 0;
        info.mesh.count = countTallerThan(info.heights, cut);
        info.mesh.visible = info.mesh.count > 0;
        const far = isFacingShown(chunk.distance, facingM, info.far);
        if (far !== info.far) {
          info.far = far;
          info.mesh.geometry = far ? info.facing : info.crossed;
        }
        triangles += info.mesh.count * (far ? 2 : 4);
      }
      return triangles;
    },
    dispose() {
      for (const info of infos.values()) {
        info.crossed.dispose();
        info.facing.dispose();
      }
      group.dispose();
      infos.clear();
    },
  };
}
