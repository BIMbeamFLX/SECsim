import { AnimationMixer, BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial, Raycaster, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batchMeshes } from '../render/batch';
import { extendMaterial, insertAfter } from '../render/shader';
import type { TextureSet } from '../render/textures';
import { bankCuts, channelFootprint, cutChannel, type BankSection } from './channel-cut';
import type { WorldData } from './format';
import { heightAt, type HeightGrid } from './heightfield';
import type { CutShape } from './layers/roads/cut';
import { buildTerrainTileArrays } from './mesh/terrain';

interface Surface {
  vertices: Float32Array;
  indices: Uint32Array;
}

/** Close exposed steps between gravel strips, including the confluence of two channel meshes. */
function closeGravelSteps(beds: Mesh[]): void {
  const lowest = new Map<string, number>();
  const strips = beds.map(mesh => {
    const geometry = mesh.geometry;
    const pos = geometry.getAttribute('position');
    const keys = Array.from({ length: pos.count }, (_, i) => {
      const key = pos.getX(i) + '/' + pos.getZ(i);
      lowest.set(key, Math.min(lowest.get(key) ?? Infinity, pos.getY(i)));
      return key;
    });
    geometry.computeBoundingBox();
    return { mesh, geometry, pos, keys };
  });
  // At a confluence, a clipped shelf can end inside another bed's triangle. Both
  // strips use the survey's world coordinates. Sample the original beds before adding walls.
  const probe = new Raycaster();
  probe.ray.direction.set(0, 1, 0);
  for (const strip of strips) {
    for (const other of strips) {
      const bounds = other.geometry.boundingBox!;
      if (strip === other || !strip.geometry.boundingBox!.intersectsBox(bounds)) continue;
      const sampled = new Set<string>();
      const { min, max } = bounds;
      strip.keys.forEach((key, i) => {
        const x = strip.pos.getX(i), z = strip.pos.getZ(i);
        if (x < min.x || x > max.x || z < min.z || z > max.z || sampled.has(key)) return;
        sampled.add(key);
        probe.ray.origin.set(x, min.y - 1, z);
        const hit = probe.intersectObject(other.mesh, false)[0];
        if (hit) lowest.set(key, Math.min(lowest.get(key)!, hit.point.y));
      });
    }
  }
  for (const { geometry, pos, keys } of strips) {
    const normal = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv');
    const indices = Array.from(geometry.index!.array);
    const edges = new Map<string, [number, number]>();
    const points = keys.map((key, i) => key + '/' + pos.getY(i));
    for (let t = 0; t < indices.length; t += 3) {
      for (let j = 0; j < 3; j++) {
        const a = indices[t + j], b = indices[t + (j + 1) % 3];
        const key = points[a] < points[b] ? points[a] + ':' + points[b] : points[b] + ':' + points[a];
        if (!edges.delete(key)) edges.set(key, [a, b]);
      }
    }
    const positions = Array.from(pos.array), normals = Array.from(normal.array), uvs = Array.from(uv.array);
    for (const [a, b] of edges.values()) {
      const ya = pos.getY(a), yb = pos.getY(b);
      const lowA = lowest.get(keys[a])!, lowB = lowest.get(keys[b])!;
      if (ya - lowA < 0.001 && yb - lowB < 0.001) continue;
      const ax = pos.getX(a), az = pos.getZ(a), bx = pos.getX(b), bz = pos.getZ(b);
      const span = Math.hypot(bx - ax, bz - az);
      if (span === 0) continue;
      const base = positions.length / 3;
      positions.push(ax, ya, az, ax, lowA, az, bx, yb, bz, bx, lowB, bz);
      for (let j = 0; j < 4; j++) normals.push((bz - az) / span, 0, (ax - bx) / span);
      uvs.push(0, ya, 0, lowA, span, yb, span, lowB);
      if (ya > lowA) indices.push(base, base + 2, base + 1);
      if (yb > lowB) indices.push(base + 2, base + 3, base + 1);
    }
    if (positions.length === pos.array.length) continue;
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
    geometry.setIndex(indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }
}

function surface(geometry: BufferGeometry): Surface {
  return { vertices: Float32Array.from(geometry.attributes.position.array),
    indices: Uint32Array.from(geometry.index!.array) };
}

/** Fit the landing apron to the corrected banks without thinning its vertical edge. */
function fitMarketLandings(geometry: BufferGeometry, grid: HeightGrid): void {
  const position = geometry.getAttribute('position');
  const columns = new Map<string, number[]>();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    // Include one terrain cell beyond the graded nodes.
    if (x < 652 || x > 1108 || z < 752 || z > 1018) continue;
    const key = x + '/' + z;
    const column = columns.get(key);
    if (column) column.push(i);
    else columns.set(key, [i]);
  }
  for (const indices of columns.values()) {
    const first = indices[0];
    const top = Math.max(...indices.map(i => position.getY(i)));
    const lift = heightAt(grid, position.getX(first), position.getZ(first)) - 0.05 - top;
    if (lift < 0.01) continue;
    for (const i of indices) position.setY(i, position.getY(i) + lift);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

/** Sink only the raster nodes touched by channels. Restore the surrounding original triangles. */
function excavate(grid: HeightGrid, cuts: CutShape[], surfaces: Surface[]): HeightGrid {
  const heights = grid.heights.slice();
  const tiles = new Set<number>();
  const tileSize = 8;
  const tileCols = Math.ceil((grid.cols - 1) / tileSize);
  const col = (x: number) => (x + grid.sizeX / 2) / grid.cellX;
  const row = (z: number) => (z + grid.sizeZ / 2) / grid.cellZ;
  for (const cut of cuts) {
    const c0 = Math.max(0, Math.floor(col(cut.minX)));
    const c1 = Math.min(grid.cols - 1, Math.ceil(col(cut.maxX)));
    const r0 = Math.max(0, Math.floor(row(cut.minZ)));
    const r1 = Math.min(grid.rows - 1, Math.ceil(row(cut.maxZ)));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const index = r * grid.cols + c;
        heights[index] = Math.min(grid.heights[index] - 12, grid.seaLevel - 3);
      }
    }
    for (let r = Math.max(0, r0 - 1) >> 3; r <= Math.min(grid.rows - 2, r1) >> 3; r++) {
      for (let c = Math.max(0, c0 - 1) >> 3; c <= Math.min(grid.cols - 2, c1) >> 3; c++) {
        tiles.add(r * tileCols + c);
      }
    }
  }
  for (const tile of tiles) {
    const col0 = (tile % tileCols) * tileSize;
    const row0 = Math.floor(tile / tileCols) * tileSize;
    const rect = { col0, row0, cols: Math.min(tileSize, grid.cols - 1 - col0),
      rows: Math.min(tileSize, grid.rows - 1 - row0) };
    const original = buildTerrainTileArrays(grid, rect, 1, 0);
    const infill = new BufferGeometry();
    infill.setAttribute('position', new BufferAttribute(original.positions, 3));
    infill.setIndex(new BufferAttribute(original.indices, 1));
    cutChannel(infill, cuts);
    if (infill.index!.count) surfaces.push(surface(infill));
    infill.dispose();
  }
  return { ...grid, heights };
}

function collectCollision(proxy: Object3D, surfaces: Surface[]): void {
  proxy.visible = false;
  proxy.traverse(o => {
    if (!(o instanceof Mesh)) return;
    const geometry = o.geometry.clone().applyMatrix4(o.matrixWorld);
    surfaces.push(surface(geometry));
    geometry.dispose();
  });
}

/** River UVs are measured in metres downstream, including bends and covered passages. */
function animateFlow(material: MeshStandardMaterial, clock: { value: number }): void {
  material.depthWrite = false;
  material.color.setRGB(0.035, 0.10, 0.092);
  material.roughness = 0.23;
  extendMaterial(material, {
    key: 'ribeira-current', uniforms: { uRiverSeconds: clock },
    edit(shader) {
      shader.vertexShader = insertAfter(shader.vertexShader, 'common', 'varying vec2 riverUV;');
      shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex', 'riverUV = uv;');
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'common',
        'varying vec2 riverUV; uniform float uRiverSeconds;');
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'normal_fragment_maps', `
        // Bank-aligned metre coordinates carry each ripple through bends. Fade frequencies
        // smaller than a few pixels before they can sparkle in distant street views.
        float downstream = riverUV.y - uRiverSeconds * 0.82;
        float crossFlow = riverUV.x + 0.22 * sin(downstream * 0.93 + riverUV.x);
        vec2 phase = vec2(10.4 * downstream + 2.7 * crossFlow,
                          19.1 * downstream - 5.8 * crossFlow + uRiverSeconds * 1.6);
        vec2 resolved = 1.0 - smoothstep(vec2(0.45), vec2(2.5), fwidth(phase));
        vec2 slope = cos(phase) * resolved * vec2(0.009, 0.003);
        vec3 acrossX = cross(dFdy(-vViewPosition), normal);
        vec3 acrossY = cross(normal, dFdx(-vViewPosition));
        float determinant = dot(dFdx(-vViewPosition), acrossX);
        vec3 gradient = acrossX * dot(slope, dFdx(phase)) + acrossY * dot(slope, dFdy(phase));
        normal = normalize(normal - sign(determinant) * gradient / max(abs(determinant), 1e-7));
        float grazing = 1.0 - abs(dot(normal, normalize(vViewPosition)));
        diffuseColor.a *= 0.70 + 0.28 * grazing * grazing;
      `);
    },
  });
}

// The surveyed masonry runs across some bridge entrances. Lower the wall
// crown at each landing before copying the collision proxies. Leave the bed,
// approach slabs and the parapets along the sides of the deck intact.
function openBridgeApproaches(root: Group, roads: WorldData['roads'], grid: HeightGrid): void {
  const entrances = roads.filter(r => r.channelBridge).flatMap(road =>
    [road.points[0], road.points[road.points.length - 1]].map(([x, z]) => ({
      x, z, y: heightAt(grid, x, z) - 0.08,
      // Allow one extra wall sample for oblique crossings.
      radius: road.width_m / 2 + 2,
    })));
  const processed = new Set<BufferGeometry>();
  const point = new Vector3();
  root.traverse(node => {
    if (!(node instanceof Mesh) || processed.has(node.geometry)) return;
    if (!/^(Basalto |basalt$|cap$|Laje de coroamento$)/.test(node.material.name) ||
        node.name.startsWith('Bank_land')) return;
    const geometry: BufferGeometry = node.geometry;
    processed.add(geometry);
    const pos = geometry.getAttribute('position');
    const local = node.matrixWorld.clone().invert();
    let changed = false;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld);
      const top = point.y;
      for (const entry of entrances) {
        if (point.y <= entry.y || (point.x - entry.x) ** 2 + (point.z - entry.z) ** 2 > entry.radius ** 2) continue;
        point.y = entry.y;
      }
      if (point.y === top) continue;
      point.applyMatrix4(local);
      pos.setXYZ(i, point.x, point.y, point.z);
      changed = true;
    }
    if (changed) {
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    }
  });
}

// The 8 m raster sometimes samples the river bed instead of the street. Restore
// the grade across the two downtown channels before clipping the banks. The
// excavated bed and its collision mesh come from the separate river survey.
function gradeMarketApproach(grid: HeightGrid, cuts: CutShape[]): void {
  const banks = channelFootprint(cuts);
  if (!banks) return;
  const { cols, rows, heights, sizeX, sizeZ, cellX, cellZ } = grid;
  const corrections = new Map<number, number>();
  for (let row = 0; row < rows; row++) {
    const z = row * cellZ - sizeZ / 2;
    if (z < 760 || z > 1010) continue;
    for (let col = 2; col < cols - 2; col++) {
      const x = col * cellX - sizeX / 2;
      if (x < 660 || x > 1100 || !banks.blocks(x, z, 2)) continue;
      // Interpolate between dry samples on this contour, skipping a second
      // submerged node where the channel runs diagonally across a cell.
      const west = banks.contains(x - cellX, z) ? 2 : 1;
      const east = banks.contains(x + cellX, z) ? 2 : 1;
      const i = row * cols + col;
      const grade = (east * heights[i - west] + west * heights[i + east]) / (west + east);
      if (grade - heights[i] > 0.25) corrections.set(i, grade);
    }
  }
  for (const [i, grade] of corrections) heights[i] = grade;
}

export async function loadSantaLuzia(data: Pick<WorldData, 'roads'>, grid: HeightGrid, assetBase: string) {
  if (!data.roads.some(r => r.id === 'w110233700' && r.bridge) ||
      !data.roads.some(r => r.id === 'w110233698' && r.bridge)) return null;
  const loader = new GLTFLoader();
  const [original, network] = await Promise.all(['santa-luzia', 'funchal-rivers'].map(
    name => loader.loadAsync(assetBase + 'models/world/' + name + '.glb')));
  const root = new Group();
  root.name = 'Ribeiras do Funchal';
  const core = original.scene;
  const survey = core.children.find(o => o.userData.banks_xz)?.userData;
  const routes = network.scene.children.find(o => o.userData.channels)?.userData;
  if (!survey || !routes) throw new Error('Missing Funchal river survey');
  const cuts = [survey.banks_xz, ...routes.channels].flatMap((s: BankSection[]) => bankCuts(s));
  gradeMarketApproach(grid, cuts);
  core.position.fromArray(survey.world_origin_x_y_z);
  // The mapped streets supply the paving, and the water shader supplies moving reflections.
  core.traverse(node => {
    if (node instanceof Mesh && ['Passeio', 'Reflexo de corrente'].includes(node.material.name)) {
      node.visible = false;
    }
  });
  root.add(core, network.scene);
  root.updateMatrixWorld(true);
  const crossings = new Set(['w110233700', 'w1270645214', 'w110233698', 'w1429088032',
    'w1429088034', 'w1429088046', ...routes.bridges]);
  for (const road of data.roads) {
    if (road.bridge && crossings.has(String(road.id))) road.channelBridge = true;
  }
  openBridgeApproaches(root, data.roads, grid);
  const proxy = core.getObjectByName('COL_channel');
  if (!proxy) throw new Error('Missing Santa Luzia collision surface');
  const surfaces: Surface[] = [];
  collectCollision(proxy, surfaces);
  const clock = { value: 0 };
  const materials = new Set<MeshStandardMaterial>();
  const proxies: Object3D[] = [];
  // The landing and its collision proxy reference the same GLB geometry.
  const landings = network.scene.getObjectByName('Bank_landings');
  if (landings instanceof Mesh) fitMarketLandings(landings.geometry, grid);
  network.scene.traverse(o => { if (o.userData.riverCollision) proxies.push(o); });
  for (const o of proxies) collectCollision(o, surfaces);
  const waterSheets = new Set(['flow', 'Água corrente · 58%']);
  root.traverse(o => {
    if (!(o instanceof Mesh)) return;
    o.receiveShadow = true;
    for (const m of [o.material].flat()) {
      if (materials.has(m)) continue;
      if (waterSheets.has(m.name)) {
        m.forceSinglePass = true;
        animateFlow(m, clock);
      }
      materials.add(m);
    }
  });
  const beds: Mesh[] = [];
  network.scene.traverseVisible(o => {
    if (o instanceof Mesh && o.material.name === 'gravel') beds.push(o);
  });
  closeGravelSteps(beds);
  // The original reach has animated positions but no texture coordinates.
  // Project its horizontal metre grid onto the surveyed direction of travel.
  const banks: BankSection[] = survey.banks_xz;
  const first = banks[0], last = banks[banks.length - 1];
  const dx = last[0] + last[2] - first[0] - first[2];
  const dz = last[1] + last[3] - first[1] - first[3];
  const span = Math.hypot(dx, dz);
  const gravelNames = new Set(['gravel', 'Cascalho seco', 'Seixo molhado']);
  const basaltGroups = new Map<Object3D, Mesh<BufferGeometry, MeshStandardMaterial>[]>();
  core.traverseVisible(mesh => {
    if (!(mesh instanceof Mesh)) return;
    const name = mesh.material.name;
    if (name.startsWith('Basalto ')) {
      const siblings = basaltGroups.get(mesh.parent!);
      if (siblings) siblings.push(mesh);
      else basaltGroups.set(mesh.parent!, [mesh]);
      // Box-project the rock grain across vertical faces, ends and tops of the cut blocks.
      const pos = mesh.geometry.getAttribute('position'), normal = mesh.geometry.getAttribute('normal');
      const uv = new BufferAttribute(new Float32Array(pos.count * 2), 2);
      const tint = new BufferAttribute(new Float32Array(pos.count * 3), 3);
      const { r, g, b } = mesh.material.color;
      for (let i = 0; i < pos.count; i++) {
        tint.setXYZ(i, r, g, b);
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const nx = Math.abs(normal.getX(i)), ny = Math.abs(normal.getY(i)), nz = Math.abs(normal.getZ(i));
        if (ny >= nx && ny >= nz) uv.setXY(i, x, z);
        else uv.setXY(i, nx >= nz ? z : x, y);
      }
      mesh.geometry.setAttribute('uv', uv);
      mesh.geometry.setAttribute('color', tint);
      return;
    }
    if (gravelNames.has(name)) beds.push(mesh);
    else if (name !== 'Água corrente · 58%') return;
    if (mesh.geometry.hasAttribute('uv')) return;
    const pos = mesh.geometry.getAttribute('position');
    const uv = new BufferAttribute(new Float32Array(pos.count * 2), 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      uv.setXY(i, (x * dz - z * dx) / span, (x * dx + z * dz) / span);
    }
    mesh.geometry.setAttribute('uv', uv);
  });
  const ground = excavate(grid, cuts, surfaces);
  grid.channelCuts = cuts;
  const gravelMaterials = [...materials].filter(m => gravelNames.has(m.name));
  const embeddedMaps = new Set([...materials].map(m => m.map));
  let basalt: MeshStandardMaterial | undefined;
  for (const [parent, stones] of basaltGroups) {
    basalt ??= stones[0].material.clone();
    basalt.name = 'Basalto Santa Luzia';
    basalt.vertexColors = true;
    basalt.color.setRGB(14, 14, 14); // Exposure of the scanned rock beneath the block tints.
    materials.add(basalt);
    for (const stone of stones) stone.material = basalt;
    if (stones.length < 2) continue;
    // The GLB splits this static mesh into identity-transform siblings, one per colour.
    const geometry = mergeGeometries(stones.map(stone => stone.geometry));
    if (!geometry) continue;
    const wall = new Mesh(geometry, basalt);
    wall.name = 'Santa Luzia basalt blocks';
    wall.receiveShadow = true;
    parent.remove(...stones);
    parent.add(wall);
  }
  const masonry: Mesh[] = [];
  network.scene.traverseVisible(node => {
    if (node instanceof Mesh && node !== landings && ['basalt', 'cap', 'cover'].includes(node.material.name)) {
      masonry.push(node);
    }
  });
  const banksBatch = batchMeshes(masonry, network.scene, 'riverbank');
  // Both surveys have fixed local transforms. The water animates through morph weights and UVs.
  for (const surveyRoot of root.children) {
    surveyRoot.traverse(node => {
      node.updateMatrix();
      node.matrixAutoUpdate = false;
    });
  }
  let gravelRepeatM = 1; // The baked bed and the shelf faces both have metre UVs.
  const mixer = new AnimationMixer(core);
  for (const clip of original.animations) {
    if (!clip.name.startsWith('Reflexos ')) mixer.clipAction(clip).play();
  }
  return { root, ground, surfaces,
    setBasaltTexture(set: Pick<TextureSet, 'map' | 'normalMap' | 'roughnessMap'>): void {
      if (!basalt) return;
      basalt.map = set.map;
      basalt.normalMap = set.normalMap;
      basalt.normalScale.setScalar(0.65);
      basalt.roughnessMap = set.roughnessMap;
      basalt.needsUpdate = true;
    },
    setBedTexture(set: Pick<TextureSet, 'map' | 'normalMap' | 'roughnessMap' | 'repeatMeters'>): void {
      if (gravelRepeatM !== set.repeatMeters) {
        const scale = gravelRepeatM / set.repeatMeters;
        for (const geometry of new Set(beds.map(bed => bed.geometry))) {
          const uv = geometry.getAttribute('uv');
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * scale, uv.getY(i) * scale);
          uv.needsUpdate = true;
        }
        gravelRepeatM = set.repeatMeters;
      }
      for (const gravel of gravelMaterials) {
        gravel.map = set.map;
        gravel.normalMap = set.normalMap;
        gravel.normalScale.setScalar(0.55);
        gravel.roughnessMap = set.roughnessMap;
        gravel.color.setRGB(0.32, 0.36, 0.46);
        if (gravel.name === 'Seixo molhado') gravel.color.multiplyScalar(0.72);
        gravel.needsUpdate = true;
      }
    },
    update(dt: number): void { clock.value += dt; mixer.update(dt); },
    dispose(): void {
      mixer.stopAllAction();
      mixer.uncacheRoot(core);
      const geometries = new Set([...banksBatch.batched].map(mesh => mesh.geometry));
      banksBatch.dispose();
      root.traverse(o => { if (o instanceof Mesh) geometries.add(o.geometry); });
      for (const geometry of geometries) geometry.dispose();
      for (const map of embeddedMaps) map?.dispose();
      for (const m of materials) m.dispose();
      root.removeFromParent();
    },
  };
}
