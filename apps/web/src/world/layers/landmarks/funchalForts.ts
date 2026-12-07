import type { Mesh, MeshStandardMaterial, Object3D, Texture } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { extendMaterial, insertAfter } from '../../../render/shader';
import { NOISE_GLSL } from '../../../render/noise.glsl';
import { CONFIG } from '../../../config';
import type { WorldData } from '../../format';
import { heightAt, type HeightGrid } from '../../heightfield';
import { prepareFootprint } from '../../mesh/buildings';
import { dressMolheCurtain } from './molheCurtain';
import { buildTiagoShore } from './tiagoShore';

/** Dressed basalt at the foot of the palace, and mineral wash on its curved ramparts. */
function finishPalaceWalls(mesh: Mesh, scene: Object3D): void {
  let stone: Texture | undefined;
  scene.getObjectByName('SOLID_arcade_0')?.traverse(node => {
    const material = (node as Mesh).material as MeshStandardMaterial | undefined;
    if (material?.name === 'Dressed volcanic stone' && material.map) stone = material.map;
  });
  if (!stone || Array.isArray(mesh.material)) return;
  mesh.material = extendMaterial(mesh.material.clone(), {
    key: 'palace-basalt-and-limewash',
    uniforms: { palaceStone: { value: stone } },
    edit(shader) {
      const varyings = 'varying vec3 plinth; varying vec4 palaceWash;';
      shader.vertexShader = insertAfter(shader.vertexShader, 'common', varyings);
      shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex', `
        float along = abs(normal.z) > abs(normal.x) ? position.x : position.z;
        plinth = vec3(along / 3.6, -position.y / 1.8,
          float(position.y < 23.0 && abs(color.r - 0.13) < 0.001));
        palaceWash = vec4(position, float(abs(color.r - 0.79) < 0.001 && abs(normal.y) < 0.2));
      `);
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'common',
        `uniform sampler2D palaceStone; ${varyings} ${NOISE_GLSL}`);
      shader.fragmentShader = insertAfter(shader.fragmentShader, 'color_fragment', `
        if (plinth.z > 0.5) {
          vec3 stone = texture2D(palaceStone, plinth.xy).rgb;
          diffuseColor.rgb *= vec3(0.22) + 20.0 * stone;
        } else if (palaceWash.w > 0.5) {
          vec3 p = palaceWash.xyz;
          float wash = secNoise3(p * vec3(0.46, 0.72, 0.46));
          float weather = secNoise3(p * vec3(1.65, 0.38, 1.65));
          float fleck = secNoise3(p * 58.0) - 0.5;
          float pixel = max(length(dFdx(p)), length(dFdy(p)));
          float grain = fleck * (1.0 - smoothstep(0.004, 0.020, pixel));
          diffuseColor.rgb *= mix(vec3(0.84, 0.82, 0.79), vec3(1.09, 1.08, 1.06), wash)
            * (0.96 + 0.08 * weather + 0.21 * grain);
        }
      `);
    },
  });
}

/** The painted palace was baked against the waterfront elevation before road grading. */
export function groundPalace(data: WorldData, grid: HeightGrid, coast: GLTF | null): void {
  if (!coast) return;
  const mesh = coast.scene.getObjectByName('Palacio_de_Sao_Lourenco') as Mesh | undefined;
  const building = data.buildings.find(b => b.id === 'w490985447');
  if (!mesh?.isMesh || !building) return;
  const ground = (x: number, z: number) => heightAt(grid, x, z);
  const footprint = prepareFootprint(building, ground, CONFIG.physics.foundationM);
  if (!footprint) return;
  // The flat eave is at 33.581 m in the GLB. The corner towers rise above that line.
  mesh.position.y = footprint.roofY - 33.58052;
  const position = mesh.geometry.getAttribute('position');
  // Below 23 m the asset contains its wall feet and basalt plinth. Move each vertical
  // section as a unit where the rigid placement would leave it hanging over the pavement.
  const feet = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (y >= 23) continue;
    const key = `${position.getX(i)},${position.getZ(i)}`;
    feet.set(key, Math.min(y, feet.get(key) ?? y));
  }
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (y >= 23) continue;
    const x = position.getX(i), z = position.getZ(i);
    const bottom = feet.get(`${x},${z}`)! + mesh.position.y;
    position.setY(i, y + Math.min(0, ground(x, z) - CONFIG.physics.foundationM - bottom));
  }
  position.needsUpdate = true;
  mesh.geometry.computeBoundingBox();
  mesh.geometry.computeBoundingSphere();
  finishPalaceWalls(mesh, coast.scene);
  building.kind = 'landmark';
  // Fourteen surveyed corners of the Baluarte Joanino are also on the palace ring.
  const bastion = data.buildings.find(b => b.id === 'w1571895529');
  if (bastion) bastion.kind = 'landmark';
}

/** Transverse expansion joints follow the three runs of the seaside concrete walk. */
function finishTiagoApron(scene: Object3D): void {
  scene.getObjectByName('SOLID_TiagoTerraces')?.traverse(node => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || mesh.material.name !== 'Architectural colour') return;
    mesh.material = extendMaterial(mesh.material.clone(), {
      key: 'tiago-seaside-concrete',
      edit(shader) {
        shader.vertexShader = insertAfter(shader.vertexShader, 'common', 'varying vec3 apron;');
        shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex', `
          apron = vec3(position.xz, float(abs(position.y - 2.1) < 0.015 && normal.y > 0.99));
        `);
        shader.fragmentShader = insertAfter(shader.fragmentShader, 'common', 'varying vec3 apron;');
        shader.fragmentShader = insertAfter(shader.fragmentShader, 'color_fragment', `
          vec2 p = apron.xy - vec2(1538.0, 1176.0);
          float run = p.x < 0.0 ? dot(p, normalize(vec2(26.0, 6.0))) :
            dot(p, normalize(vec2(21.0, -8.0)));
          if (p.x > 21.0) run = length(vec2(21.0, -8.0))
            + dot(p - vec2(21.0, -8.0), normalize(vec2(16.6, -4.5)));
          float joint = abs(fract(run / 3.8 + 0.5) - 0.5) * 3.8;
          float width = max(fwidth(run), 0.001);
          float groove = (1.0 - smoothstep(0.006, 0.014 + width, joint))
            * min(1.0, 0.02 / width);
          vec2 cell = floor(p * 58.0);
          vec3 seed = fract(vec3(cell.xyx) * 0.1031);
          seed += dot(seed, seed.yzx + 33.33);
          float grit = fract((seed.x + seed.y) * seed.z) - 0.5;
          float close = 1.0 - smoothstep(0.006, 0.024, max(fwidth(p.x), fwidth(p.y)));
          diffuseColor.rgb *= mix(1.0, 0.94 - 0.48 * groove + 0.20 * grit * close, apron.z);
        `);
      },
    });
  });
}

/** Limewashed sea battery between São Tiago's three basalt corners. */
export function paintTiagoBattery(scene: Object3D, lampLevel: { value: number }): void {
  const upper = scene.getObjectByName('SOLID_TiagoTerraces');
  const curtain = scene.getObjectByName('SOLID_Curtainw1571749618');
  const lime = upper?.children.map(node => (node as Mesh).material)
    .find(material => material && !Array.isArray(material) && material.name === 'Ochre limewash');
  if (!lime || Array.isArray(lime)) return;
  curtain?.traverse(node => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || mesh.material.name !== 'Salt-weathered basalt') return;
    const geometry = mesh.geometry;
    const index = geometry.index;
    if (!index) return;
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    const stone: number[] = [], plaster: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      const front = [a, b, c].every(vertex => {
        const x = position.getX(vertex);
        return normal.getZ(vertex) > 0.85 && position.getZ(vertex) > 1161.5 &&
          ((x > 1515.6 && x < 1538.2) || (x > 1539.6 && x < 1556.6));
      });
      (front ? plaster : stone).push(a, b, c);
    }
    if (!plaster.length) return;
    geometry.setIndex(stone.concat(plaster));
    geometry.clearGroups();
    geometry.addGroup(0, stone.length, 0);
    geometry.addGroup(stone.length, plaster.length, 1);
    const wash = extendMaterial(lime.clone(), {
      key: 'tiago-sea-battery',
      uniforms: { uFortLamp: lampLevel },
      edit(shader) {
        shader.vertexShader = insertAfter(shader.vertexShader, 'common', 'varying vec2 batteryFace;');
        shader.vertexShader = insertAfter(shader.vertexShader, 'begin_vertex', 'batteryFace = position.xy;');
        shader.fragmentShader = insertAfter(shader.fragmentShader, 'common', 'uniform float uFortLamp; varying vec2 batteryFace;');
        shader.fragmentShader = insertAfter(shader.fragmentShader, 'color_fragment', `
          float batteryHeight = batteryFace.y;
          float footprint = max(fwidth(batteryHeight), 0.015);
          float belt = clamp((min(batteryHeight + 0.5 * footprint, 9.58)
            - max(batteryHeight - 0.5 * footprint, 9.30)) / footprint, 0.0, 1.0);
          diffuseColor.rgb *= mix(0.69, 1.16, smoothstep(1.1, 4.5, batteryHeight));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.066, 0.064), belt);
        `);
        shader.fragmentShader = insertAfter(shader.fragmentShader, 'emissivemap_fragment', `
          float h = max(batteryFace.y - 2.1, 0.0);
          float dx = min(min(abs(batteryFace.x - 1519.2), abs(batteryFace.x - 1533.3)),
                         min(abs(batteryFace.x - 1544.2), abs(batteryFace.x - 1554.0)));
          float cone = dx / (1.0 + 0.38 * h);
          float beam = exp2(-cone * cone - 0.22 * h);
          totalEmissiveRadiance += uFortLamp * beam * diffuseColor.rgb * vec3(1.05, 0.64, 0.34);
        `);
      },
    });
    mesh.material = [mesh.material, wash];
  });
}

/** Install the surveyed fort shells and collect the walkable surfaces in both waterfront art sets. */
export async function prepareFunchalForts(data: WorldData, grid: HeightGrid, coast: GLTF | null, base: string) {
  groundPalace(data, grid, coast);
  const forts = data.buildings.some(b => b.id === 'w1571749618')
    ? await new GLTFLoader().loadAsync(base + 'models/world/funchal-forts.glb')
      .catch(error => { console.warn('Fort terraces unavailable', error); return null; })
    : null;
  const fortLampLevel = { value: 0 };
  const memorial = forts?.scene.getObjectByName('JacksonAtSocorro');
  if (forts) {
    dressMolheCurtain(forts.scene);
    finishTiagoApron(forts.scene);
    paintTiagoBattery(forts.scene, fortLampLevel);
    forts.scene.add(buildTiagoShore());
  }
  if (memorial) memorial.position.y = heightAt(grid, memorial.position.x, memorial.position.z);
  const fortIds = new Set(['w1571749618', 'w165551867', 'w746954604']);
  if (forts) for (const building of data.buildings) {
    if (fortIds.has(String(building.id))) building.kind = 'landmark';
  }
  // Ground the hauled-out skiffs on the graded shingle before registering their collisions.
  coast?.scene.traverse(node => {
    if (!node.name.startsWith('SOLID_fishing_skiff') && !node.name.startsWith('SOLID fishing skiff')) return;
    node.traverse(child => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry.boundingBox!;
      const x = (bounds.min.x + bounds.max.x) / 2, z = (bounds.min.z + bounds.max.z) / 2;
      mesh.geometry.translate(0, heightAt(grid, x, z) - bounds.min.y - 0.10, 0);
    });
  });
  const passageMeshes: {vertices: Float32Array; indices: Uint32Array}[] = [];
  for (const art of [coast, forts]) art?.scene.traverse(node => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    let parent: Object3D | null = node;
    while (parent && !parent.name.startsWith('SOLID')) parent = parent.parent;
    if (!parent) return;
    const positions = mesh.geometry.getAttribute('position');
    const indices = mesh.geometry.index;
    passageMeshes.push({ vertices: Float32Array.from(positions.array), indices: indices
      ? Uint32Array.from(indices.array) : Uint32Array.from({ length: positions.count }, (_, i) => i) });
  });
  return { forts, fortLampLevel, passageMeshes, collisionBuildings:
    forts ? data.buildings.filter(b => !fortIds.has(String(b.id))) : data.buildings };
}
