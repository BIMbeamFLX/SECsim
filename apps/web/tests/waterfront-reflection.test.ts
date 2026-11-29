import { Color, Group, Scene, Texture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createWaterMaterial } from '../src/world/layers/sea/ocean';
import { REFLECTION_RANGE_M, trackWaterfront } from '../src/world/layers/sea/waterfront';

function fixture() {
  const scene = new Scene();
  const eye = new Group();
  const material = createWaterMaterial({
    mode: 'ocean', normalMap: new Texture(), waterfront: new Texture(),
  }).material;
  return { scene, eye, material, u: material.uniforms };
}

describe('waterfront reflections', () => {
  it('follows the sky moon direction and clears moonlight at moonset', () => {
    const water = createWaterMaterial({ mode: 'ocean', normalMap: new Texture() });
    const light = {
      elapsed: 0, sunDirection: new Vector3(0, -1, 0), sunColor: new Color(), daylight: 0,
      moonDirection: new Vector3(-0.8, 0.6, 0), moonlight: 0.4,
      horizonColor: new Color(), envMap: null,
    };
    water.update(light);
    expect(water.material.uniforms.uMoonDir.value).toEqual(light.moonDirection);
    expect(water.material.uniforms.uMoonlight.value).toBe(0.4);
    light.moonDirection.set(-0.8, -0.6, 0);
    light.moonlight = 0;
    water.update(light);
    expect(water.material.uniforms.uMoonlight.value).toBe(0);
  });

  it('fades the battery lamp reflection from night through dusk to daylight', () => {
    const water = createWaterMaterial({
      mode: 'ocean', normalMap: new Texture(), waterfront: new Texture(),
    });
    for (const [daylight, expected] of [[0, 1], [0.33, 0.5], [1, 0]]) {
      water.update({
        elapsed: 0, daylight, sunDirection: new Vector3(), sunColor: new Color(),
        moonDirection: new Vector3(), moonlight: 0, horizonColor: new Color(), envMap: null,
      });
      expect(water.material.uniforms.uFortLamp.value).toBeCloseTo(expected);
    }
  });

  it('uses only sky when the atlas or real waterfront mesh is absent', () => {
    const plain = createWaterMaterial({ mode: 'ocean', normalMap: new Texture() }).material;
    expect(plain.defines.SEC_WATERFRONT).toBeUndefined();
    expect(plain.uniforms.uWaterfront).toBeUndefined();
    const { scene, eye, material, u } = fixture();
    const harbour = new Group(), standIn = new Group();
    harbour.name = 'harbour'; standIn.name = 'three-master';
    harbour.add(standIn); scene.add(harbour);
    trackWaterfront(scene, material)(eye, 0);
    expect(u.uRefWeight.value).toBe(0);
  });

  it('projects the true berth position and yaw onto the matching view of the ship', () => {
    const { scene, eye, material, u } = fixture();
    const harbour = new Group(), ship = new Group(), fine = new Group();
    harbour.name = 'harbour'; ship.name = 'three-master'; fine.name = 'fine';
    scene.add(harbour); harbour.add(ship); ship.add(fine);
    ship.position.set(12, 3, 81); ship.rotation.y = Math.PI / 2;
    eye.position.set(12, 9, 181);
    const update = trackWaterfront(scene, material);
    update(eye, 3);
    expect(u.uRefOrigin.value.toArray()).toEqual([12, 3, 81]);
    expect(u.uRefFrame.value.toArray()).toEqual([50, 34, 0, 6]);
    expect(u.uRefWeight.value).toBe(1);
    harbour.visible = false;
    update(eye, 3);
    expect(u.uRefWeight.value).toBe(0);
    harbour.visible = true;
    eye.position.z = 81 + REFLECTION_RANGE_M - 30;
    update(eye, 3);
    expect(u.uRefWeight.value).toBeCloseTo(0.5);
    eye.position.z += 50;
    update(eye, 3);
    expect(u.uRefWeight.value).toBe(0);
  });

  it('uses the correct surveyed shell for each fort and fades out in the open Atlantic', () => {
    const { scene, eye, material, u } = fixture();
    for (const name of ['SOLID_TiagoTerraces', 'SOLID_MolheTerraces']) {
      const shell = new Group(); shell.name = name; scene.add(shell);
    }
    const update = trackWaterfront(scene, material);
    for (const [x, z, row] of [[1533, 1200, 1], [-30, 1820, 2]]) {
      eye.position.set(x, 5, z);
      update(eye, 0);
      expect(u.uRefFrame.value.z).toBe(row);
      expect(u.uRefWeight.value).toBe(1);
    }
    eye.position.set(1100, 7, 1900);
    update(eye, 0);
    expect(u.uRefWeight.value).toBe(0);
  });
});
