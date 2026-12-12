import {
  BoxGeometry, Group, Mesh, MeshStandardMaterial, Scene, Uint8BufferAttribute,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGreyGentlemen } from '../src/cinematic/scenes/office/grey';

function model() {
  const geometry = new BoxGeometry(0.4, 1.8, 0.25);
  geometry.deleteAttribute('uv');
  const colors = new Uint8Array(geometry.attributes.position.count * 4).fill(128);
  geometry.setAttribute('color', new Uint8BufferAttribute(colors, 4, true));
  const mesh = new Mesh(geometry, new MeshStandardMaterial());
  mesh.position.y = 0.9;
  const scene = new Group().add(mesh);
  return { gltf: { scene } as GLTF, mesh };
}

describe('the clock-faced bank clerks', () => {
  beforeEach(() => { vi.stubGlobal('window', {}); });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('loads only mounted poses and keeps the seat and fade when a GLB arrives', async () => {
    const figure = model();
    const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(figure.gltf);
    const grey = createGreyGentlemen(1);
    const fallback = vi.spyOn(grey.seated.geometry, 'dispose');
    const dispose = vi.spyOn(figure.mesh.geometry, 'dispose');
    new Scene().add(grey.seated);
    grey.seat({ x: 3, z: 8, yaw: 1 });
    grey.setFade(0.7);
    const pose = grey.seated.instanceMatrix.array.slice();
    await Promise.resolve();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(loader.mock.calls[0][0]).toMatch(/\/grey-seated\.glb$/);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(grey.seated.geometry).toBe(figure.mesh.geometry);
    expect(grey.seated.geometry.attributes.color.itemSize).toBe(3);
    expect(grey.seated.geometry.attributes.color.getX(0)).toBeCloseTo(128 / 255);
    expect(grey.seated.instanceMatrix.array).toEqual(pose);
    expect((grey.seated.material as MeshStandardMaterial).opacity).toBeCloseTo(1 - 0.7 * 0.85);
    grey.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('updates all standing instances with a single download', async () => {
    const figure = model();
    const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(figure.gltf);
    const grey = createGreyGentlemen(3);
    grey.place([[0, 0, 0], [1, 2, 0], [2, 3, 0]]);
    new Scene().add(grey.standing);
    await Promise.resolve();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(loader.mock.calls[0][0]).toMatch(/\/grey-standing\.glb$/);
    expect(grey.standing.count).toBe(3);
    expect(grey.standing.geometry).toBe(figure.mesh.geometry);
    grey.dispose();
  });

  it('retains the fallback on failure and disposes a late result after a skip', async () => {
    const figure = model();
    const late = vi.spyOn(figure.mesh.geometry, 'dispose');
    vi.spyOn(GLTFLoader.prototype, 'loadAsync')
      .mockRejectedValueOnce(new Error('optional pack missing'))
      .mockResolvedValueOnce(figure.gltf);
    const grey = createGreyGentlemen();
    const fallback = grey.standing.geometry;
    const scene = new Scene().add(grey.standing);
    await Promise.resolve();
    expect(grey.standing.geometry).toBe(fallback);
    scene.add(grey.seated);
    grey.dispose();
    await Promise.resolve();
    expect(late).toHaveBeenCalledTimes(1);
    expect(scene.children).toHaveLength(0);
  });
});
