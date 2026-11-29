import { BoxGeometry, type BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { expect, it } from 'vitest';
import { dressMolheCurtain } from '../src/world/layers/landmarks/molheCurtain';

it('keeps both collidable faces clear of the harbour lift and reuses the fort finishes', () => {
  const scene = new Group(), curtain = new Group();
  curtain.name = 'SOLID_Curtainw746954604';
  scene.add(curtain);
  for (const name of ['Salt-weathered basalt', 'Architectural colour']) {
    curtain.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ name })));
  }
  dressMolheCurtain(scene);
  for (const [i, name] of ['SOLID_MolheButtress', 'SOLID_MolheOutcrop'].entries()) {
    const face = scene.getObjectByName(name) as Mesh<BufferGeometry, MeshStandardMaterial>;
    if (i === 0) expect(face.material).toBe((curtain.children[i] as Mesh).material);
    else expect(face.material.customProgramCacheKey()).toContain('molhe-volcanic-fissures');
    const bounds = face.geometry.boundingBox!;
    expect(bounds.max.x < -30 || bounds.min.x > -26).toBe(true);
    expect(bounds.max.y).toBeLessThan(13.7);
    expect(face.geometry.index!.count).toBeGreaterThan(0);
  }
});
