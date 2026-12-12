import { Bone, Box3, Group, Object3D, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { fitNapfather } from '../src/npc/napfather';
import { SIGNAL } from '../src/table/soundDemo.data';

it('attaches one low-cost mask to the head and follows a nod without changing the Builder', () => {
  const scene = new Group();
  const head = new Bone();
  head.name = 'Head';
  head.position.y = 1.5;
  scene.add(head);
  expect(fitNapfather(scene)).toBeNull();
  const wrap = new Object3D();
  wrap.name = 'Builder_Wrap';
  scene.add(wrap);
  const player = scene.clone();
  const mask = fitNapfather(scene)!;
  expect(mask.parent).toBe(head);
  expect(fitNapfather(scene)).toBeNull();
  expect(player.getObjectByName('Builder_Wrap')!.visible).toBe(true);
  expect(wrap.visible).toBe(false);
  expect(mask.geometry.attributes.position.count / 3).toBeLessThan(3000);
  const centre = () => new Box3().setFromObject(scene).getCenter(new Vector3());
  const start = centre();
  expect(start.y).toBeCloseTo(1.7, 1);
  head.rotation.x = 0.6;
  expect(start.distanceTo(centre())).toBeGreaterThan(0.04);
});

it('lets the device finish out of sight and fail as soon as a witness appears', () => {
  expect(SIGNAL.filter(line => line[1] === 'SANDWICH').map(line => line[2])).toEqual(['yes', 'no']);
  expect(SIGNAL.at(-2)?.[2]).toMatch(/^34\/34/);
  expect(SIGNAL.at(-1)?.[2]).toMatch(/^0\/34/);
});
