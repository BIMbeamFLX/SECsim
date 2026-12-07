/**
 * Getting a quality tier ready ahead: work in slices, programs linked under another tier's
 * lights, shader stages kept across a rebuild, and the terrain's program twin.
 */
import {
  BackSide,
  BoxGeometry,
  DataTexture,
  InstancedMesh,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  type Object3D,
  PerspectiveCamera,
  PointLight,
  Scene,
  ShaderMaterial,
  SkinnedMesh,
  SpotLight,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it } from 'vitest';
import type { Quality } from '../src/config';
import { runInSlices, runToEnd } from '../src/render/slices';
import type { TextureSet } from '../src/render/textures';
import {
  keepShaderStages,
  lightFreeParts,
  precompileForLights,
  precompileScene,
  unkeptShaderMeshes,
} from '../src/render/warmup';
import type { WorldContext } from '../src/world/context';
import { buildTerrainMaps } from '../src/world/layers/terrain/maps';
import { createTerrainMaterial, terrainProgramTwin } from '../src/world/layers/terrain/material';
import { buildOccupancy } from '../src/world/layers/vegetation/occupancy';
import { placePlants, placePlantsInSteps } from '../src/world/layers/vegetation/placement';
import { worldZones } from '../src/world/zones';
import { makeGrid } from './helpers';

/** What a fake renderer saw: each compile with the spot lights the scene held then. */
interface CompileCall {
  object: Object3D;
  spots: number;
  materials: Material[];
}

/** A renderer that records compile calls and the spot lights visible at that moment. */
function recordingRenderer(scene: Scene, calls: CompileCall[]): WebGLRenderer {
  let target: unknown = null;
  return {
    getRenderTarget: () => target,
    setRenderTarget: (next: unknown) => {
      target = next;
    },
    compile(object: Object3D) {
      let spots = 0;
      scene.traverseVisible((node) => {
        if ((node as SpotLight).isSpotLight) spots += 1;
      });
      const materials: Material[] = [];
      object.traverse((node) => {
        const material = (node as Mesh).material as Material | undefined;
        if (material) materials.push(material);
      });
      calls.push({ object, spots, materials });
      return new Set(materials);
    },
  } as unknown as WebGLRenderer;
}

function lambertMesh(): Mesh {
  return new Mesh(undefined, new MeshBasicMaterial());
}

it.each([true, false])('prepares pooled figure depth when shadows are enabled (%s)', async enabled => {
  const scene = new Scene();
  const figure = new SkinnedMesh();
  figure.visible = false;
  figure.castShadow = true;
  figure.customDepthMaterial = new MeshDepthMaterial();
  scene.add(figure);
  const calls: CompileCall[] = [];
  const renderer = Object.assign(recordingRenderer(scene, calls), {
    shadowMap: { enabled }, properties: { get: () => ({}) }, info: { programs: [] },
  });
  await precompileScene(renderer, scene, new PerspectiveCamera(), false);
  expect(calls.flatMap(call => call.materials)).toEqual(
    enabled ? [figure.material, figure.customDepthMaterial] : [figure.material],
  );
  expect(figure.visible).toBe(false);
  expect(scene.children).toEqual([figure]);
});

it('prelinks shared opaque and instanced depth variants without changing the live casters', async () => {
  const scene = new Scene();
  const first = lambertMesh(), second = lambertMesh();
  const instanced = new InstancedMesh(first.geometry, first.material, 2);
  const wings = new BoxGeometry();
  wings.morphAttributes.position = [wings.attributes.position.clone()];
  const flock = new InstancedMesh(wings, first.material, 2);
  flock.setMorphAt(0, new Mesh(wings));
  flock.count = 0;
  flock.visible = false;
  for (const mesh of [first, second, instanced, flock]) {
    mesh.castShadow = true;
    scene.add(mesh);
  }
  const calls: CompileCall[] = [];
  const renderer = Object.assign(recordingRenderer(scene, calls), {
    shadowMap: { enabled: true }, properties: { get: () => ({}) }, info: { programs: [] },
  });
  await precompileScene(renderer, scene, new PerspectiveCamera(), false);
  expect(calls[1].materials).toHaveLength(3);
  const morphCaster = calls[1].object.children.find(node => (node as Mesh).geometry === wings);
  expect((morphCaster as InstancedMesh).morphTexture).toBe(flock.morphTexture);
  expect(calls[1].materials.every(m => m instanceof MeshDepthMaterial && m.side === BackSide)).toBe(true);
  expect(scene.children).toEqual([first, second, instanced, flock]);
  expect(first.customDepthMaterial).toBeUndefined();
});

describe('work in slices', () => {
  function* counter(steps: number): Generator<void, number> {
    for (let i = 0; i < steps; i += 1) yield;
    return steps;
  }

  it('runs a generator to its result at once or in slices', async () => {
    expect(runToEnd(counter(5))).toBe(5);
    let now = 0;
    let pauses = 0;
    const result = await runInSlices(
      counter(10),
      3,
      () => (now += 1),
      async () => {
        pauses += 1;
      },
    );
    expect(result).toBe(10);
    // Every third step uses up the slice and hands the thread back.
    expect(pauses).toBeGreaterThanOrEqual(3);
  });

  it('places the same plants in slices as at once', async () => {
    const grid = makeGrid(61, 61, 8, 8, (_x, z) => 4 + Math.max(0, 200 - z) * 0.3);
    const occupancy = buildOccupancy({
      sizeX: grid.sizeX,
      sizeZ: grid.sizeZ,
      roads: [],
      buildings: [],
      areas: [],
    });
    const input = { grid, trees: [[0, 8]] as [number, number][], occupancy, density: 1.2,
      maxPlants: 5000, seed: 11 };
    const once = placePlants(input);
    const sliced = await runInSlices(placePlantsInSteps(input), 0, () => 0, async () => {});
    expect(once.count).toBeGreaterThan(20);
    expect(Array.from(sliced.x)).toEqual(Array.from(once.x));
    expect(Array.from(sliced.model)).toEqual(Array.from(once.model));
  });
});

describe('programs linked ahead for another tier', () => {
  it('compiles parts without their own lights, never a light twice', () => {
    const sky = new Group();
    const dome = lambertMesh();
    sky.add(dome, new PointLight());
    const town = new Group();
    town.add(lambertMesh(), lambertMesh());
    expect(lightFreeParts(sky)).toEqual([dome]);
    expect(lightFreeParts(town)).toEqual([town]);
    // A mesh that holds a light is compiled alone, without its children.
    const lamp = lambertMesh();
    lamp.add(new SpotLight());
    const parts = lightFreeParts(lamp);
    expect(parts).toHaveLength(1);
    expect(parts[0].children).toHaveLength(0);
    expect((parts[0] as Mesh).material).toBe(lamp.material);
  });

  it('compiles each part under the other tier, then under its own lights', async () => {
    const scene = new Scene();
    const sky = new Group();
    sky.add(lambertMesh(), new SpotLight(), new SpotLight());
    const town = new Group();
    town.add(lambertMesh());
    scene.add(sky, town);
    const calls: CompileCall[] = [];
    const renderer = recordingRenderer(scene, calls);
    const standIn = lambertMesh();
    const camera = new PerspectiveCamera();
    const expected = { spot: 4, point: 0 };
    await precompileForLights(renderer, scene, camera, true, expected, [standIn], undefined,
      async () => {});
    // The stand-in only under the other tier's lights; each part under both.
    expect(calls.map((call) => call.spots)).toEqual([4, 4, 2, 4, 2]);
    expect(calls[0].object).toBe(standIn);
    // The stand-in lights are gone afterwards.
    let spots = 0;
    scene.traverse((node) => {
      if ((node as SpotLight).isSpotLight) spots += 1;
    });
    expect(spots).toBe(2);
  });

  it('stops once aborted', async () => {
    const scene = new Scene();
    scene.add(lambertMesh(), lambertMesh(), lambertMesh());
    const calls: CompileCall[] = [];
    const stop = new AbortController();
    await precompileForLights(recordingRenderer(scene, calls), scene, new PerspectiveCamera(),
      true, { spot: 0, point: 0 }, [], stop.signal, async () => stop.abort());
    expect(calls).toHaveLength(2);
  });
});

describe('shader stages kept across a rebuild', () => {
  const shader = (fragment: string): ShaderMaterial =>
    new ShaderMaterial({
      vertexShader: 'void main() { gl_Position = vec4(0.0); }',
      fragmentShader: fragment,
      uniforms: { uMap: { value: new DataTexture() }, uLevel: { value: 2 } },
      defines: { SEC_LEVEL: 2 },
    });

  it('picks one mesh per shader source, ShaderMaterials only', () => {
    const root = new Group();
    const a = shader('void main() { gl_FragColor = vec4(1.0); }');
    root.add(new Mesh(undefined, a), new Mesh(undefined, a.clone()), lambertMesh());
    root.add(new Mesh(undefined, shader('void main() { gl_FragColor = vec4(0.5); }')));
    expect(unkeptShaderMeshes(root, new Set())).toHaveLength(2);
  });

  it('compiles a twin with the same settings that holds no texture', () => {
    const scene = new Scene();
    const material = shader('void main() { gl_FragColor = vec4(0.25); }');
    const mesh = new Mesh(undefined, material);
    scene.add(mesh);
    const calls: CompileCall[] = [];
    const renderer = recordingRenderer(scene, calls);
    const camera = new PerspectiveCamera();
    expect(keepShaderStages(renderer, scene, camera, true, scene)).toBe(1);
    expect(calls).toHaveLength(1);
    const twin = calls[0].materials[0] as ShaderMaterial;
    expect(twin).not.toBe(material);
    expect(twin).toBeInstanceOf(ShaderMaterial);
    expect(twin.fragmentShader).toBe(material.fragmentShader);
    expect(twin.defines).toEqual(material.defines);
    expect(Object.keys(twin.uniforms)).toEqual(Object.keys(material.uniforms));
    expect(Object.values(twin.uniforms).every((uniform) => uniform.value === null)).toBe(true);
    // The proxy never joins the scene graph, and the original keeps its mesh.
    expect(calls[0].object.parent).toBeNull();
    expect(scene.children).toEqual([mesh]);
    expect(mesh.material).toBe(material);
    // Kept once per renderer and source.
    expect(keepShaderStages(renderer, scene, camera, true, scene)).toBe(0);
  });
});

describe('terrain program twin', () => {
  /** Flat sets at a small size, no canvas. */
  function stubTextures(): WorldContext['textures'] {
    const image = (): DataTexture => new DataTexture(new Uint8Array(64 * 64 * 4).fill(128), 64, 64);
    const set = (name: string): TextureSet =>
      ({
        name,
        map: image(),
        normalMap: image(),
        roughnessMap: image(),
        aoMap: image(),
        metalnessMap: image(),
        repeatMeters: 2,
        source: 'procedural',
        meanColor: [0.3, 0.3, 0.3],
        ready: Promise.resolve(),
      }) as unknown as TextureSet;
    return { get: set, has: () => true } as unknown as WorldContext['textures'];
  }

  it('has the program key and defines of the real material on every tier', () => {
    const grid = makeGrid(33, 33, 8, 8, () => 10);
    const maps = buildTerrainMaps(grid, [], worldZones({ lat: 32.65, lon: -16.91 }));
    for (const quality of ['low', 'medium', 'high'] as Quality[]) {
      const real = createTerrainMaterial(grid, maps, stubTextures(), quality, 64, 1);
      const twin = terrainProgramTwin(quality);
      expect(twin.customProgramCacheKey()).toBe(real.material.customProgramCacheKey());
      expect(twin.defines).toEqual(real.material.defines);
      expect(twin.type).toBe(real.material.type);
      real.dispose();
      twin.dispose();
    }
  });
});
