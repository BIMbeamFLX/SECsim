import { BoxGeometry, Color, Frustum, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import { expect, it } from 'vitest';
import { cullStreetDetails } from '../src/world/layers/madeiraDetails';

it('keeps partly visible basalt and restores each tint when the camera turns back', () => {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 2);
  const matrices = [new Matrix4().makeScale(8, 1, 1).setPosition(513, 0, 0),
    new Matrix4().makeTranslation(-600, 0, 0)];
  const update = cullStreetDetails(mesh, matrices, i => new Color(i, 0, 1 - i));
  const view = (left: number, right: number) => new Frustum().setFromProjectionMatrix(
    new Matrix4().makeOrthographic(left, right, 10, -10, -10, 10),
  );
  update(view(500, 510));
  expect(mesh.count).toBe(1);
  expect(mesh.instanceMatrix.array[12]).toBe(513);
  update(view(0, 5));
  expect(mesh.visible).toBe(false);
  update(view(-605, -595));
  expect(mesh.visible).toBe(true);
  expect(mesh.instanceMatrix.array[12]).toBe(-600);
  expect(Array.from(mesh.instanceColor!.array.slice(0, 3))).toEqual([1, 0, 0]);
  update(view(-700, 700));
  expect(mesh.count).toBe(2);
  expect(Array.from(mesh.instanceColor!.array)).toEqual([0, 0, 1, 1, 0, 0]);
});
