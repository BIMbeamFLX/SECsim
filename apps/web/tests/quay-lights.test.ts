import { BufferGeometry, Float32BufferAttribute, PerspectiveCamera, Points, Scene, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { createWaterMaterial } from '../src/world/layers/sea/ocean';
import { specularFoot, trackQuayLights } from '../src/world/layers/sea/quayLights';

function fixture(positions = [0, 5, 0, 25, 80, 0, 0, 4, 100], limit?: number) {
  const scene = new Scene();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(positions.map((_, i) =>
    [1, 0.6, 0.2][i % 3]), 3));
  const bulbs = new Points(geometry);
  bulbs.name = 'props-lamp-glow';
  scene.add(bulbs);
  const material = createWaterMaterial({ mode: 'ocean', normalMap: new Texture(), quayLights: true }).material;
  const camera = new PerspectiveCamera();
  camera.position.set(0, 10, 30); camera.lookAt(0, 5, 0);
  const update = trackQuayLights(scene, material, 0, (_x, z) => z < 40 ? -5 : 12, limit);
  return { update, camera, u: material.uniforms, bulbs };
}

describe('quay lights', () => {
  it('centres the reflection where the eye sees the real bulb across the water plane', () => {
    expect(specularFoot(10, 5)).toBeCloseTo(2 / 3);
    const { update, camera, u } = fixture();
    update(camera, 0, 1);
    expect(u.uQuayCount.value).toBe(1);
    expect(u.uQuayFoot.value[0].x).toBe(0);
    expect(u.uQuayFoot.value[0].y).toBeCloseTo(10);
    expect(u.uQuayTrail.value[0].w).toBeCloseTo(0.8);
  });

  it('keeps the trail across the basin when six nearer lamps are off screen', () => {
    const besideShip = Array.from({ length: 6 }, (_, i) => [12 + i, 5, 26]).flat();
    const { update, camera, u } = fixture([...besideShip, 0, 5, -40]);
    update(camera, 0, 1);
    expect(u.uQuayCount.value).toBe(6);
    expect(u.uQuayFoot.value.some((foot: { x: number }) => foot.x === 0)).toBe(true);
  });

  it('keeps a finite reflection directly beneath the camera', () => {
    const { update, camera, u } = fixture([0, 5, 30]);
    update(camera, 0, 1);
    expect(u.uQuayCount.value).toBe(1);
    expect(Math.abs(u.uQuayFoot.value[0].w)).toBeCloseTo(1 / 1.1);
    expect(u.uQuayTrail.value[0].x).toBeCloseTo(1 / 3);
  });

  it('limits the low tier to three ranked reflections', () => {
    const positions = Array.from({ length: 6 }, (_, i) => [0, 5, -i * 4]).flat();
    const { update, camera, u } = fixture(positions, 3);
    update(camera, 0, 1);
    expect(u.uQuayCount.value).toBe(3);
  });

  it('omits the trails for day, hidden bulbs, open ocean and materials without quay lights', () => {
    const { update, camera, u, bulbs } = fixture();
    update(camera, 1, 1);
    expect(u.uQuayCount.value).toBe(0);
    bulbs.visible = false; update(camera, 0, 2);
    expect(u.uQuayCount.value).toBe(0);
    bulbs.visible = true; camera.position.z = 300; update(camera, 0, 3);
    expect(u.uQuayCount.value).toBe(0);
    const plain = createWaterMaterial({ mode: 'ocean', normalMap: new Texture() }).material;
    expect(plain.defines.SEC_QUAY_LIGHTS).toBeUndefined();
    expect(plain.uniforms.uQuayFoot).toBeUndefined();
  });
});
